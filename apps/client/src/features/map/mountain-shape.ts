import type { Coord } from '@heroes/shared'

/**
 * Which of the eight neighbours of a mountain are known mountains, as bits.
 * A corner bit is dropped when both sides beside it are set, since the corner
 * is then filled anyway; that keeps the number of distinct tile shapes small.
 */
export const mountainBit = {
  n: 1,
  ne: 2,
  e: 4,
  se: 8,
  s: 16,
  sw: 32,
  w: 64,
  nw: 128,
} as const

const neighbourOffsets = [
  { bit: mountainBit.n, dx: 0, dy: -1 },
  { bit: mountainBit.ne, dx: 1, dy: -1 },
  { bit: mountainBit.e, dx: 1, dy: 0 },
  { bit: mountainBit.se, dx: 1, dy: 1 },
  { bit: mountainBit.s, dx: 0, dy: 1 },
  { bit: mountainBit.sw, dx: -1, dy: 1 },
  { bit: mountainBit.w, dx: -1, dy: 0 },
  { bit: mountainBit.nw, dx: -1, dy: -1 },
] as const

const cornerRules = [
  { corner: mountainBit.ne, sides: mountainBit.n | mountainBit.e },
  { corner: mountainBit.se, sides: mountainBit.s | mountainBit.e },
  { corner: mountainBit.sw, sides: mountainBit.s | mountainBit.w },
  { corner: mountainBit.nw, sides: mountainBit.n | mountainBit.w },
] as const

/** Drops corner bits that the two sides beside them already cover. */
export function normalizeMountainShape(bits: number): number {
  return cornerRules.reduce(
    (shape, { corner, sides }) =>
      (shape & sides) === sides ? shape & ~corner : shape,
    bits,
  )
}

/** The shape of the mountain tile at `coord`, given the known mountains. */
export function mountainShapeAt(
  coord: Coord,
  mountains: ReadonlySet<string>,
): number {
  const bits = neighbourOffsets.reduce(
    (sum, { bit, dx, dy }) =>
      mountains.has(`${coord.x + dx},${coord.y + dy}`) ? sum | bit : sum,
    0,
  )
  return normalizeMountainShape(bits)
}

/** Every distinct shape a mountain tile can have, in ascending order. */
export function mountainShapes(): number[] {
  const shapes = new Set<number>()
  for (let bits = 0; bits < 256; bits++) {
    shapes.add(normalizeMountainShape(bits))
  }
  return [...shapes].sort((a, b) => a - b)
}
