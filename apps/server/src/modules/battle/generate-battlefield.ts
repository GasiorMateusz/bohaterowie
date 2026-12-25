import type { RandomSource } from '../../kernel/index.js'
import type { HexCoord } from './hex-geometry.js'
import type { Battlefield } from './battlefield.js'

export interface StartHexes {
  attacker: HexCoord[]
  defender: HexCoord[]
}

export interface GeneratedBattlefield {
  battlefield: Battlefield
  start: StartHexes
}

/**
 * Places each side on its own column: the attacker on q = 0 and the defender
 * on q = size - 1. Each stack gets a distinct hex. Obstacles are added later.
 */
export function generateBattlefield(
  options: { size: number; attackerCount: number; defenderCount: number },
  random: RandomSource,
): GeneratedBattlefield {
  const { size, attackerCount, defenderCount } = options
  if (attackerCount > size || defenderCount > size) {
    throw new RangeError(
      `Each side needs at most ${size} stacks on a battlefield of size ${size}`,
    )
  }
  return {
    battlefield: { size, impassable: [] },
    start: {
      attacker: pickRows(size, attackerCount, random).map((r) => ({ q: 0, r })),
      defender: pickRows(size, defenderCount, random).map((r) => ({
        q: size - 1,
        r,
      })),
    },
  }
}

/** Distinct rows chosen uniformly, in the order they were drawn. */
function pickRows(size: number, count: number, random: RandomSource): number[] {
  const remaining = Array.from({ length: size }, (_, index) => index)
  const picked: number[] = []
  for (let drawn = 0; drawn < count; drawn += 1) {
    const index = random.integer(0, remaining.length - 1)
    picked.push(...remaining.splice(index, 1))
  }
  return picked
}
