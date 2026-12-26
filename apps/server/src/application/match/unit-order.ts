import type { Town, UnitStack } from '@heroes/shared'
import type { MatchRules } from './match-types.js'

/*
 * Units are stored in the order in which they arrived, so the order tells of
 * exchanges that the opponent did not see. Everything that one player learns
 * about the units of the other must pass through here: it then has the order of
 * the balance configuration.
 */

export function orderStacks(
  stacks: readonly UnitStack[],
  { balance }: MatchRules,
): UnitStack[] {
  const order = Object.keys(balance.units)
  // Experience is the owner's secret, so only type and count pass.
  return stacks
    .map(({ unitTypeId, count }) => ({ unitTypeId, count }))
    .sort((a, b) => order.indexOf(a.unitTypeId) - order.indexOf(b.unitTypeId))
}

export function orderRecruits(
  recruits: Town['availableRecruits'],
  { balance }: MatchRules,
): Town['availableRecruits'] {
  return Object.fromEntries(
    Object.keys(balance.units).map((id) => [id, recruits[id] ?? 0]),
  )
}
