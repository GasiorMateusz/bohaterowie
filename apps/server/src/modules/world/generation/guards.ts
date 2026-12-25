import type { MapObject, ResourceType, UnitTypeId } from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'
import { armiesOfStrength } from './armies.js'
import { pickOne } from './random-choice.js'

/**
 * One guard strength for the whole map (FR-006). Every passage uses it, so the
 * two start zones face the same passage guards.
 */
export function drawPassageStrength(
  random: RandomSource,
  range: { minimum: number; maximum: number },
): number {
  return random.integer(range.minimum, range.maximum)
}

/** A neutral group for a passage: the same rules and reward as any neutral group. */
export function passageGuard(
  random: RandomSource,
  strength: number,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
  reward: Readonly<Record<ResourceType, number>>,
): MapObject {
  return {
    kind: 'neutral',
    army: pickOne(random, armiesOfStrength(strength, unitStrength)),
    reward: { ...reward },
    defeated: false,
  }
}
