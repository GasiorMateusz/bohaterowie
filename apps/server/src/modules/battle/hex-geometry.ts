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

/** The battlefield is a rhombus: 0 <= q < size and 0 <= r < size. */
export function isInBounds(hex: HexCoord, size: number): boolean {
  return hex.q >= 0 && hex.q < size && hex.r >= 0 && hex.r < size
}
