import type { Coord } from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'

/**
 * Quadrants are numbered 0 to 3 in ring order, clockwise from the top left:
 * 0 top left, 1 top right, 2 bottom right, 3 bottom left. Opposite quadrants
 * are opposite corners, so start zones in quadrants 0 and 2 (or 1 and 3) are
 * never adjacent.
 */

/** Zone seeds keep this many cells away from the middle lines of the map. */
const seedMargin = 2

export function cornerOf(size: number, quadrant: number): Coord {
  const last = size - 1
  switch (quadrant) {
    case 0:
      return { x: 0, y: 0 }
    case 1:
      return { x: last, y: 0 }
    case 2:
      return { x: last, y: last }
    case 3:
      return { x: 0, y: last }
    default:
      throw new Error(`Quadrant ${quadrant} does not exist`)
  }
}

/** A town spot: random within `cornerSize` cells of the corner of its quadrant. */
export function pickTown(
  random: RandomSource,
  size: number,
  quadrant: number,
  cornerSize: number,
): Coord {
  const corner = cornerOf(size, quadrant)
  return {
    x: Math.abs(corner.x - random.integer(0, cornerSize - 1)),
    y: Math.abs(corner.y - random.integer(0, cornerSize - 1)),
  }
}

/** A seed for a neutral zone: random inside its quadrant, away from its edges. */
export function pickInQuadrant(
  random: RandomSource,
  size: number,
  quadrant: number,
): Coord {
  const low: [number, number] = [
    seedMargin,
    Math.floor(size / 2) - 1 - seedMargin,
  ]
  const high: [number, number] = [
    Math.ceil(size / 2) + seedMargin,
    size - 1 - seedMargin,
  ]
  const onRight = quadrant === 1 || quadrant === 2
  const onBottom = quadrant === 2 || quadrant === 3
  const [x0, x1] = onRight ? high : low
  const [y0, y1] = onBottom ? high : low
  return {
    x: random.integer(x0, x1),
    y: random.integer(y0, y1),
  }
}
