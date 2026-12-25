import {
  accept,
  reject,
  type RandomSource,
  type Result,
} from '../../kernel/index.js'
import type { Battlefield } from './battlefield.js'
import { isPassable } from './battlefield.js'
import { columnRows, sameHex, type HexCoord } from './hex-geometry.js'
import { reachableHexes } from './movement.js'

export interface StartHexes {
  attacker: HexCoord[]
  defender: HexCoord[]
}

export interface GeneratedBattlefield {
  battlefield: Battlefield
  start: StartHexes
}

export interface BattlefieldOptions {
  size: number
  attackerCount: number
  defenderCount: number
  obstaclePercent: number
  /** Obstacle layouts tried before giving up. */
  maxAttempts: number
}

/**
 * Places each side on its own column: the attacker on q = 0 and the defender
 * on q = size - 1, each stack on a distinct hex. Then places impassable hexes
 * away from the start hexes. A layout is kept only when every start hex can
 * reach the others through passable hexes. Fails when no layout qualifies in
 * `maxAttempts` tries.
 */
export function generateBattlefield(
  options: BattlefieldOptions,
  random: RandomSource,
): Result<GeneratedBattlefield> {
  const { size, attackerCount, defenderCount, obstaclePercent, maxAttempts } =
    options
  if (attackerCount > size || defenderCount > size) {
    throw new RangeError(
      `Each side needs at most ${size} stacks on a battlefield of size ${size}`,
    )
  }
  const start: StartHexes = {
    attacker: pickRows(0, size, attackerCount, random).map((r) => ({
      q: 0,
      r,
    })),
    defender: pickRows(size - 1, size, defenderCount, random).map((r) => ({
      q: size - 1,
      r,
    })),
  }
  const startHexes = [...start.attacker, ...start.defender]
  const candidates = allHexes(size).filter(
    (hex) => !startHexes.some((taken) => sameHex(taken, hex)),
  )
  const obstacleCount = Math.round((size ** 2 * obstaclePercent) / 100)
  if (obstacleCount > candidates.length) {
    return reject(
      'INTERNAL_ERROR',
      `Cannot place ${obstacleCount} obstacles on a battlefield of size ${size}`,
    )
  }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const battlefield: Battlefield = {
      size,
      impassable: takeRandom(random, candidates, obstacleCount),
    }
    if (connects(battlefield, startHexes)) {
      return accept({ battlefield, start })
    }
  }
  return reject(
    'INTERNAL_ERROR',
    `No connected battlefield found in ${maxAttempts} attempts`,
  )
}

/** True when every hex can be reached from the first one over passable hexes. */
function connects(field: Battlefield, hexes: readonly HexCoord[]): boolean {
  const [first, ...rest] = hexes
  if (first === undefined || !isPassable(field, first)) return false
  const reached = reachableHexes(field, [], first, field.size ** 2)
  return rest.every((hex) => reached.some((other) => sameHex(other, hex)))
}

function allHexes(size: number): HexCoord[] {
  return Array.from({ length: size }, (_, q) =>
    columnRows(size, q).map((r) => ({ q, r })),
  ).flat()
}

/** Distinct rows of column q chosen uniformly, in the order they were drawn. */
function pickRows(
  q: number,
  size: number,
  count: number,
  random: RandomSource,
): number[] {
  return takeRandom(random, columnRows(size, q), count)
}

/** `count` distinct items chosen uniformly, in the order they were drawn. */
function takeRandom<T>(
  random: RandomSource,
  items: readonly T[],
  count: number,
): T[] {
  const remaining = [...items]
  const picked: T[] = []
  for (let drawn = 0; drawn < count; drawn += 1) {
    const index = random.integer(0, remaining.length - 1)
    picked.push(...remaining.splice(index, 1))
  }
  return picked
}
