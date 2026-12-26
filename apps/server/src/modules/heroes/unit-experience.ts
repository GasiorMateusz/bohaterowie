import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'

/** A stack with this total; no experience is not stored. */
export function withExperience(
  { unitTypeId, count }: UnitStack,
  experience: number,
): UnitStack {
  return experience > 0
    ? { unitTypeId, count, experience }
    : { unitTypeId, count }
}

/** The part of the total that `moved` units of the stack own, rounded down. */
export function experienceShare(stack: UnitStack, moved: number): number {
  return Math.floor(((stack.experience ?? 0) * moved) / stack.count)
}

/**
 * The army after a fight. Dead units take their share of the experience with
 * them, then the survivors split `amount` equally, rounded down per stack.
 */
export function shareExperience(
  before: Army,
  survivors: Army,
  amount: number,
): { army: Army; given: number } {
  const units = survivors.stacks.reduce((total, { count }) => total + count, 0)
  let given = 0
  const stacks = survivors.stacks.map((stack) => {
    const old = before.stacks.find(
      ({ unitTypeId }) => unitTypeId === stack.unitTypeId,
    )
    if (!old) throw new Error(`No "${stack.unitTypeId}" stood in this fight`)
    const share = Math.floor((amount * stack.count) / units)
    given += share
    return withExperience(stack, experienceShare(old, stack.count) + share)
  })
  return { army: { stacks }, given }
}

/** The experience that leaves an army with the given units. */
export function experienceOfUnits(
  army: Army,
  units: ReadonlyMap<UnitTypeId, number>,
): Map<UnitTypeId, number> {
  return new Map(
    army.stacks.map((stack) => [
      stack.unitTypeId,
      experienceShare(stack, units.get(stack.unitTypeId) ?? 0),
    ]),
  )
}

/** `levels` holds the experience per unit of level 1 and up. */
type Thresholds = readonly { experience: number }[]

export function unitLevel(
  { count, experience = 0 }: UnitStack,
  levels: Thresholds,
): number {
  // The total is compared, so that no average has to be rounded.
  return levels.filter((level) => experience >= level.experience * count).length
}

/** Per unit, rounded up; null at the highest level. */
export function experienceToNext(
  stack: UnitStack,
  levels: Thresholds,
): number | null {
  const next = levels[unitLevel(stack, levels)]
  return next === undefined
    ? null
    : Math.ceil(next.experience - (stack.experience ?? 0) / stack.count)
}
