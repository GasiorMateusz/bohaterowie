/** Axial hex coordinate: q is the column, r the row (flat-top layout). */
export interface HexCoord {
  q: number
  r: number
}

/** The six neighbours in a fixed order. */
const DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
]

export function sameHex(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r
}

export function neighbours(hex: HexCoord): HexCoord[] {
  return DIRECTIONS.map((direction) => ({
    q: hex.q + direction.q,
    r: hex.r + direction.r,
  }))
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q
  const dr = a.r - b.r
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

/**
 * The battlefield is a rectangle of `size` columns and `size` rows. Odd
 * columns sit half a hex lower than even ones (odd-q layout), so in axial
 * coordinates the rows of column q start at `shift - floor(q / 2)`. The shift
 * keeps every r non-negative.
 */
function rowShift(size: number): number {
  return Math.floor((size - 1) / 2)
}

/** The axial r values of the hexes in column q, top to bottom. */
export function columnRows(size: number, q: number): number[] {
  const first = rowShift(size) - Math.floor(q / 2)
  return Array.from({ length: size }, (_, index) => first + index)
}

export function isInBounds(hex: HexCoord, size: number): boolean {
  if (hex.q < 0 || hex.q >= size) return false
  const first = rowShift(size) - Math.floor(hex.q / 2)
  return hex.r >= first && hex.r < first + size
}
