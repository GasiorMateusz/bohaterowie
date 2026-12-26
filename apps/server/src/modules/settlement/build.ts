import type { BuildingId, OwnTown, Town, UnitTypeId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { spend, type Resources } from '../economy/index.js'

/** For each building one entry per level, from level 1 up. */
export interface BuildingRules {
  /** `dailyGold` is the total at that level, not an addition. */
  townhall: readonly { cost: Resources; dailyGold: number }[]
  units: Readonly<
    Record<UnitTypeId, readonly { cost: Resources; weeklyGrowth: number }[]>
  >
}

/** The Gold that the town's Townhall adds to its owner's daily income. */
export function townhallGold(town: Town, rules: BuildingRules): number {
  const level = town.buildings.townhall ?? 0
  return rules.townhall[level - 1]?.dailyGold ?? 0
}

/**
 * Buys the next level of a building. Checked in this order: ILLEGAL_ACTION for
 * an unknown building, the highest level, or a second purchase of the day;
 * INSUFFICIENT_RESOURCES.
 */
export function build(
  town: OwnTown,
  resources: Resources,
  buildingId: BuildingId,
  rules: BuildingRules,
): Result<{ town: OwnTown; resources: Resources }> {
  // The id comes from a client, so 'constructor' must not match a prototype.
  const unitLevels = Object.hasOwn(rules.units, buildingId)
    ? rules.units[buildingId]
    : undefined
  const levels = buildingId === 'townhall' ? rules.townhall : unitLevels
  if (!levels) {
    return reject('ILLEGAL_ACTION', 'The town has no such building')
  }
  const level = town.buildings[buildingId] ?? 0
  const cost = levels[level]?.cost
  if (!cost) {
    return reject('ILLEGAL_ACTION', 'This building is at its highest level')
  }
  if (town.builtToday) {
    return reject('ILLEGAL_ACTION', 'The town has already built today')
  }

  const payment = spend(resources, cost)
  if (!payment.ok) return payment
  const built = {
    ...town,
    buildings: { ...town.buildings, [buildingId]: level + 1 },
    builtToday: true,
  }
  const growth = unitLevels?.[level]?.weeklyGrowth
  return accept({
    town:
      growth === undefined
        ? built
        : withGrowth(built, buildingId, growth, level === 0),
    resources: payment.value,
  })
}

/** Only the first level gives recruits at once: half a week, rounded up. */
function withGrowth(
  town: OwnTown,
  unitTypeId: UnitTypeId,
  growth: number,
  isFirstLevel: boolean,
): OwnTown {
  const atOnce = isFirstLevel ? Math.ceil(growth / 2) : 0
  return {
    ...town,
    weeklyGrowth: { ...town.weeklyGrowth, [unitTypeId]: growth },
    availableRecruits: {
      ...town.availableRecruits,
      [unitTypeId]: (town.availableRecruits[unitTypeId] ?? 0) + atOnce,
    },
  }
}
