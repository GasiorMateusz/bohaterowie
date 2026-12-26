import type { BuildingId, OwnTown, UnitTypeId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { spend, type Resources } from '../economy/index.js'

/** For each building one entry per level, from level 1 up. */
export interface BuildingRules {
  units: Readonly<
    Record<UnitTypeId, readonly { cost: Resources; weeklyGrowth: number }[]>
  >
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
  const levels = Object.hasOwn(rules.units, buildingId)
    ? rules.units[buildingId]
    : undefined
  if (!levels) {
    return reject('ILLEGAL_ACTION', 'The town has no such building')
  }
  const level = town.buildings[buildingId] ?? 0
  const next = levels[level]
  if (!next) {
    return reject('ILLEGAL_ACTION', 'This building is at its highest level')
  }
  if (town.builtToday) {
    return reject('ILLEGAL_ACTION', 'The town has already built today')
  }

  const payment = spend(resources, next.cost)
  if (!payment.ok) return payment
  // Only the first level gives recruits at once: half a week, rounded up.
  const atOnce = level === 0 ? Math.ceil(next.weeklyGrowth / 2) : 0
  return accept({
    town: {
      ...town,
      buildings: { ...town.buildings, [buildingId]: level + 1 },
      weeklyGrowth: {
        ...town.weeklyGrowth,
        [buildingId]: next.weeklyGrowth,
      },
      availableRecruits: {
        ...town.availableRecruits,
        [buildingId]: (town.availableRecruits[buildingId] ?? 0) + atOnce,
      },
      builtToday: true,
    },
    resources: payment.value,
  })
}
