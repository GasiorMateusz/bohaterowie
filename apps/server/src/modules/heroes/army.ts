import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'
import { withExperience } from './unit-experience.js'

/** Adds up stacks of the same unit type, in order of first appearance. */
export function countByType(
  stacks: readonly UnitStack[],
): Map<UnitTypeId, number> {
  const counts = new Map<UnitTypeId, number>()
  for (const { unitTypeId, count } of stacks) {
    counts.set(unitTypeId, (counts.get(unitTypeId) ?? 0) + count)
  }
  return counts
}

/** Leaves out zero counts; throws when a count cannot be a stack. */
export function toArmy(counts: Iterable<[UnitTypeId, number]>): Army {
  const stacks: UnitStack[] = []
  for (const [unitTypeId, count] of counts) {
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RangeError(`Invalid unit count ${count} for "${unitTypeId}"`)
    }
    if (count > 0) stacks.push({ unitTypeId, count })
  }
  return { stacks }
}

/** Builds an army from unit counts and leaves out zero counts. */
export function createArmy(units: Partial<Record<UnitTypeId, number>>): Army {
  return toArmy(
    Object.entries(units).map(([unitTypeId, count = 0]) => [unitTypeId, count]),
  )
}

/** Merged stacks add up their experience. */
export function addUnits(army: Army, stacks: readonly UnitStack[]): Army {
  const all = [...army.stacks, ...stacks]
  const experience = new Map<UnitTypeId, number>()
  for (const { unitTypeId, experience: own = 0 } of all) {
    experience.set(unitTypeId, (experience.get(unitTypeId) ?? 0) + own)
  }
  return {
    stacks: toArmy(countByType(all)).stacks.map((stack) =>
      withExperience(stack, experience.get(stack.unitTypeId) ?? 0),
    ),
  }
}

export function countUnits(army: Army): number {
  return army.stacks.reduce((total, { count }) => total + count, 0)
}
