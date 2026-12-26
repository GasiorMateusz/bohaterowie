import type {
  Army,
  ItemId,
  ItemTransfer,
  TransferDirection,
  UnitTransfer,
  UnitTypeId,
} from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { countByType, toArmy } from './army.js'
import { experienceOfUnits, withExperience } from './unit-experience.js'

export interface ExchangeSide {
  army: Army
  /** Null for a garrison, which cannot hold items. */
  inventory: ItemId[] | null
}

interface Gifts {
  units: ReadonlyMap<UnitTypeId, number>
  items: readonly ItemId[]
}

/**
 * Applies all transfers or none. Only the final result is checked against the
 * inventory limit, so two full heroes can swap items. ILLEGAL_ACTION when a
 * side gives units or items it does not have, when an item goes to a garrison,
 * and when the exchange would change nothing: an accepted command must change
 * the sender's view. Who may meet for an exchange is the caller's concern.
 */
export function exchange(
  source: ExchangeSide,
  target: ExchangeSide,
  transfers: {
    units: readonly UnitTransfer[]
    items: readonly ItemTransfer[]
  },
  inventoryLimit: number,
): Result<{ source: ExchangeSide; target: ExchangeSide }> {
  if (
    !transfers.units.every(
      ({ count }) => Number.isSafeInteger(count) && count > 0,
    )
  ) {
    return reject('ILLEGAL_ACTION', 'A unit count must be a positive integer')
  }

  const giftsIn = (direction: TransferDirection): Gifts => ({
    units: countByType(
      transfers.units.filter((transfer) => transfer.direction === direction),
    ),
    items: transfers.items
      .filter((transfer) => transfer.direction === direction)
      .map(({ itemId }) => itemId),
  })
  const fromSource = giftsIn('sourceToTarget')
  const fromTarget = giftsIn('targetToSource')

  if (!holdsUnits(source, fromSource) || !holdsUnits(target, fromTarget)) {
    return reject('ILLEGAL_ACTION', 'A side does not have the units it gives')
  }
  if (
    transfers.items.length > 0 &&
    (source.inventory === null || target.inventory === null)
  ) {
    return reject('ILLEGAL_ACTION', 'A garrison cannot hold items')
  }
  if (!holdsItems(source, fromSource) || !holdsItems(target, fromTarget)) {
    return reject('ILLEGAL_ACTION', 'A side does not have the items it gives')
  }
  // A valid item transfer always changes both sides, so only units can cancel.
  if (
    transfers.items.length === 0 &&
    haveSameUnits(fromSource.units, fromTarget.units)
  ) {
    return reject('ILLEGAL_ACTION', 'The exchange would change nothing')
  }

  const result = {
    source: applyGifts(source, fromSource, target.army, fromTarget),
    target: applyGifts(target, fromTarget, source.army, fromSource),
  }
  if (
    [result.source, result.target].some(
      ({ inventory }) =>
        inventory !== null && inventory.length > inventoryLimit,
    )
  ) {
    return reject('INVENTORY_FULL', 'A hero cannot carry that many items')
  }
  return accept(result)
}

function holdsUnits({ army }: ExchangeSide, given: Gifts): boolean {
  const held = countByType(army.stacks)
  return [...given.units].every(
    ([unitTypeId, count]) => count <= (held.get(unitTypeId) ?? 0),
  )
}

function holdsItems({ inventory }: ExchangeSide, given: Gifts): boolean {
  return (
    new Set(given.items).size === given.items.length &&
    given.items.every((itemId) => inventory?.includes(itemId))
  )
}

function haveSameUnits(first: Gifts['units'], second: Gifts['units']): boolean {
  return (
    first.size === second.size &&
    [...first].every(([unitTypeId, count]) => second.get(unitTypeId) === count)
  )
}

function applyGifts(
  { army, inventory }: ExchangeSide,
  given: Gifts,
  other: Army,
  received: Gifts,
): ExchangeSide {
  const counts = countByType(army.stacks)
  for (const [unitTypeId, count] of given.units) {
    counts.set(unitTypeId, (counts.get(unitTypeId) ?? 0) - count)
  }
  for (const [unitTypeId, count] of received.units) {
    counts.set(unitTypeId, (counts.get(unitTypeId) ?? 0) + count)
  }
  // Both directions are taken from the armies as they were before.
  const kept = new Map(
    army.stacks.map((stack) => [stack.unitTypeId, stack.experience ?? 0]),
  )
  for (const [unitTypeId, moved] of experienceOfUnits(army, given.units)) {
    kept.set(unitTypeId, (kept.get(unitTypeId) ?? 0) - moved)
  }
  for (const [unitTypeId, moved] of experienceOfUnits(other, received.units)) {
    kept.set(unitTypeId, (kept.get(unitTypeId) ?? 0) + moved)
  }
  return {
    army: {
      stacks: toArmy(counts).stacks.map((stack) =>
        withExperience(stack, kept.get(stack.unitTypeId) ?? 0),
      ),
    },
    inventory: inventory && [
      ...inventory.filter((itemId) => !given.items.includes(itemId)),
      ...received.items,
    ],
  }
}
