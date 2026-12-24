import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'

type UnitStrength = Readonly<Record<UnitTypeId, number>>

/**
 * For each strength in the range, every army that has exactly this strength.
 * Throws when a strength has none, so that a bad configuration fails on every
 * seed and not only on the seeds that happen to draw that strength.
 */
export function armiesByStrength(
  range: { minimum: number; maximum: number },
  unitStrength: UnitStrength,
): Army[][] {
  const units = Object.entries(unitStrength)
  return Array.from(
    { length: range.maximum - range.minimum + 1 },
    (_, index) => {
      const strength = range.minimum + index
      const armies = stackCombinations(units, strength)
      if (armies.length === 0) {
        throw new Error(
          `No combination of units has a strength of exactly ${strength}`,
        )
      }
      return armies.map((stacks) => ({ stacks }))
    },
  )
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
