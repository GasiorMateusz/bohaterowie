import type {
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
  describeRank,
  unitName,
} from '../../ui/labels.js'

export type TownTab = 'garrison' | 'recruitment' | 'heroes'

type Resources = Record<ResourceType, number>

/** Prices and limits for display; see displayBalance. */
export interface TownRules {
  units: Record<
    UnitTypeId,
    { strength: number; cost: Resources; weeklyGrowth: number }
  >
  heroPrice: Resources
  activeHeroLimit: number
}

/** How many units the player wants to buy, before pool and funds limit it. */
export type RecruitCounts = Readonly<Record<UnitTypeId, number>>

export interface RecruitRow {
  key: UnitTypeId
  name: string
  details: string
  count: number
  maximum: number
  total: string
  /** Null when there is nothing to buy or no command can be sent. */
  command: ClientCommand | null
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
  recruits: RecruitRow[]
  heroes: TownHeroRow[]
}

export function describeTown(
  app: AppState,
  counts: RecruitCounts,
  rules: TownRules,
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
    garrison: town.garrison.stacks.map((stack) => {
      const name = unitName(stack.unitTypeId)
      const rank = describeRank(stack)
      return {
        key: stack.unitTypeId,
        name: rank === null ? name : `${name} · ${rank}`,
        count: String(stack.count),
      }
    }),
    recruits: Object.entries(rules.units).map(([unitTypeId, unit]) => {
      const pool = town.availableRecruits[unitTypeId] ?? 0
      const maximum = affordable(resources, unit.cost, pool)
      const count = Math.min(counts[unitTypeId] ?? 0, maximum)
      return {
        key: unitTypeId,
        name: unitName(unitTypeId),
        details: `${describeResources(unit.cost)} each · Strength ${unit.strength} · ${pool} available, +${unit.weeklyGrowth} per week`,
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
      }
    }),
    heroes: describeHeroes(app, rules, canAct),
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
