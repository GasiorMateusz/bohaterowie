import type {
  BuildingId,
  ClientCommand,
  HeroId,
  ResourceType,
  UnitTypeId,
} from '@heroes/shared'
import { describeActionBlock, type AppState } from '../../session/index.js'
import {
  describeArmy,
  describeResources,
  heroName,
  unitName,
} from '../../ui/labels.js'

export type TownTab = 'garrison' | 'recruitment' | 'heroes'

type Resources = Record<ResourceType, number>

/** Prices and limits for display; see displayBalance. */
export interface TownRules {
  units: Record<UnitTypeId, { strength: number; cost: Resources }>
  heroPrice: Resources
  activeHeroLimit: number
  buildings: {
    units: Record<UnitTypeId, { cost: Resources; weeklyGrowth: number }[]>
  }
}

/** How many units the player wants to buy, before pool and funds limit it. */
export type RecruitCounts = Readonly<Record<UnitTypeId, number>>

export interface BuildingRow {
  key: BuildingId
  /** The current level and its effect. */
  status: string
  /** Price and effect of the next level, or that there is none. */
  offer: string
  /** Null at the highest level, which needs no button. */
  label: 'Build' | 'Upgrade' | null
  /** Why the next level cannot be bought now. */
  reason: string | null
  /** Null when it cannot be bought or no command can be sent. */
  command: ClientCommand | null
  /** The player is asked to confirm this purchase. */
  isAsking: boolean
}

export interface RecruitRow {
  key: UnitTypeId
  name: string
  details: string
  count: number
  maximum: number
  total: string
  /** Null when there is nothing to buy or no command can be sent. */
  command: ClientCommand | null
  building: BuildingRow
}

export interface TownHeroRow {
  key: HeroId
  name: string
  status: string
  /** Null for an active hero, which needs no button. */
  button: { label: string; command: ClientCommand | null } | null
  /** Why hiring is impossible. */
  reason: string | null
}

export interface TownModel {
  resources: string
  block: string | null
  garrison: { key: string; name: string; count: string }[]
  /** Whether the town can still build today. */
  buildNotice: string
  recruits: RecruitRow[]
  heroes: TownHeroRow[]
}

export function describeTown(
  app: AppState,
  counts: RecruitCounts,
  rules: TownRules,
  pendingBuild: BuildingId | null = null,
): TownModel | null {
  const { view } = app
  if (view === null) return null
  const { resources, town } = view.ownPlayer
  const block = describeActionBlock(app)
  const canAct = block === null
  return {
    resources: `Gold ${resources.gold} · Wood ${resources.wood}`,
    // A pending command is too short to explain; the buttons are disabled.
    block: block === null || block.kind === 'pending' ? null : block.text,
    garrison: town.garrison.stacks.map(({ unitTypeId, count }) => ({
      key: unitTypeId,
      name: unitName(unitTypeId),
      count: String(count),
    })),
    buildNotice: town.builtToday
      ? 'Your town has already built today.'
      : 'Your town can build once today.',
    recruits: Object.entries(rules.units).map(([unitTypeId, unit]) => {
      const pool = town.availableRecruits[unitTypeId] ?? 0
      const maximum = affordable(resources, unit.cost, pool)
      const count = Math.min(counts[unitTypeId] ?? 0, maximum)
      return {
        key: unitTypeId,
        name: unitName(unitTypeId),
        details: `${describeResources(unit.cost)} each · Strength ${unit.strength} · ${pool} available, +${town.weeklyGrowth[unitTypeId] ?? 0} per week`,
        count,
        maximum,
        total:
          count === 0
            ? ''
            : describeResources({
                gold: unit.cost.gold * count,
                wood: unit.cost.wood * count,
              }),
        command:
          canAct && count > 0
            ? { type: 'town.recruit', townId: town.id, unitTypeId, count }
            : null,
        building: describeUnitBuilding(
          app,
          unitTypeId,
          rules,
          pendingBuild,
          canAct,
        ),
      }
    }),
    heroes: describeHeroes(app, rules, canAct),
  }
}

function describeUnitBuilding(
  { view }: AppState,
  unitTypeId: UnitTypeId,
  rules: TownRules,
  pendingBuild: BuildingId | null,
  canAct: boolean,
): BuildingRow {
  const { town, resources } = view!.ownPlayer
  const levels = rules.buildings.units[unitTypeId] ?? []
  const level = town.buildings[unitTypeId] ?? 0
  const next = levels[level]
  const built = levels[level - 1]
  const status = built
    ? `Building level ${level} · ${built.weeklyGrowth} per week`
    : 'Building not built'
  if (next === undefined) {
    return {
      key: unitTypeId,
      status,
      offer: 'Highest level',
      label: null,
      reason: null,
      command: null,
      isAsking: false,
    }
  }
  // The same order as on the server.
  const reason = town.builtToday
    ? 'Already built today.'
    : affordable(resources, next.cost, 1) < 1
      ? 'You cannot afford this building.'
      : null
  const atOnce =
    level === 0 ? `, ${Math.ceil(next.weeklyGrowth / 2)} at once` : ''
  return {
    key: unitTypeId,
    status,
    offer: `Level ${level + 1}: ${describeResources(next.cost)} · ${next.weeklyGrowth} per week${atOnce}`,
    label: level === 0 ? 'Build' : 'Upgrade',
    reason,
    command:
      canAct && reason === null
        ? { type: 'town.build', townId: town.id, buildingId: unitTypeId }
        : null,
    isAsking: pendingBuild === unitTypeId && reason === null,
  }
}

function describeHeroes(
  { view }: AppState,
  rules: TownRules,
  canAct: boolean,
): TownHeroRow[] {
  if (view === null) return []
  const { heroes, town, resources } = view.ownPlayer
  const active = heroes.filter(({ status }) => status === 'active')
  // The same order as on the server.
  const reason =
    active.length >= rules.activeHeroLimit
      ? `You cannot have more than ${rules.activeHeroLimit} active heroes.`
      : active.some(
            ({ position }) =>
              position?.x === town.position.x && position.y === town.position.y,
          )
        ? 'Another hero stands on the town. Move it away first.'
        : affordable(resources, rules.heroPrice, 1) < 1
          ? 'You cannot afford this hero.'
          : null

  return heroes.map((hero, index) => {
    const row = { key: hero.id, name: heroName(index) }
    if (hero.status === 'active') {
      return {
        ...row,
        status: `On the map · ${describeArmy(hero.army)}`,
        button: null,
        reason: null,
      }
    }
    const verb = hero.status === 'available' ? 'Hire' : 'Buy back'
    return {
      ...row,
      status:
        hero.status === 'available'
          ? 'Not hired yet. Arrives without units or items.'
          : 'Defeated. Returns without units or items.',
      button: {
        label: `${verb} for ${describeResources(rules.heroPrice)}`,
        command:
          canAct && reason === null
            ? { type: 'hero.buyBack', townId: town.id, heroId: hero.id }
            : null,
      },
      reason,
    }
  })
}

function affordable(resources: Resources, cost: Resources, limit: number) {
  const byType = (['gold', 'wood'] as const)
    .filter((type) => cost[type] > 0)
    .map((type) => Math.floor(resources[type] / cost[type]))
  return Math.min(limit, ...byType)
}
