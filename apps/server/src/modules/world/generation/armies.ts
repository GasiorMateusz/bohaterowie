import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'

type UnitStrength = Readonly<Record<UnitTypeId, number>>

const memo = new WeakMap<UnitStrength, Map<number, readonly Army[]>>()

/**
 * Every army whose strength is exactly `strength`. Throws when there is none,
 * so that an unusable configuration fails on every seed and not only on the
 * seeds that happen to draw that strength. Results are cached per configuration.
 */
export function armiesOfStrength(
  strength: number,
  unitStrength: UnitStrength,
): readonly Army[] {
  const byStrength =
    memo.get(unitStrength) ?? new Map<number, readonly Army[]>()
  memo.set(unitStrength, byStrength)
  const cached = byStrength.get(strength)
  if (cached !== undefined) return cached
  const armies = stackCombinations(Object.entries(unitStrength), strength).map(
    (stacks) => ({ stacks }),
  )
  if (armies.length === 0) {
    throw new Error(
      `No combination of units has a strength of exactly ${strength}`,
    )
  }
  byStrength.set(strength, armies)
  return armies
}

function stackCombinations(
  units: readonly [UnitTypeId, number][],
  strength: number,
): UnitStack[][] {
  const [unit, ...otherUnits] = units
  if (unit === undefined) {
    return strength === 0 ? [[]] : []
  }
  const [unitTypeId, each] = unit
  return Array.from({ length: Math.floor(strength / each) + 1 }, (_, count) => {
    const stack = count === 0 ? [] : [{ unitTypeId, count }]
    return stackCombinations(otherUnits, strength - count * each).map(
      (others) => [...stack, ...others],
    )
  }).flat()
}
