import type { ResourceType } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

export type Resources = Record<ResourceType, number>

/** Adds income or a reward; a missing resource counts as zero. */
export function gain(
  balance: Resources,
  amount: Partial<Resources>,
): Resources {
  return {
    gold: balance.gold + (amount.gold ?? 0),
    wood: balance.wood + (amount.wood ?? 0),
  }
}

/** INSUFFICIENT_RESOURCES when any single resource is too low. */
export function spend(balance: Resources, cost: Resources): Result<Resources> {
  if (balance.gold < cost.gold || balance.wood < cost.wood) {
    return reject('INSUFFICIENT_RESOURCES', 'Not enough resources')
  }
  return accept({
    gold: balance.gold - cost.gold,
    wood: balance.wood - cost.wood,
  })
}

export function multiplyCost(unitCost: Resources, count: number): Resources {
  return { gold: unitCost.gold * count, wood: unitCost.wood * count }
}

/** Gold + Wood, as counted in the turn-limit score. */
export function totalResources(balance: Resources): number {
  return balance.gold + balance.wood
}
