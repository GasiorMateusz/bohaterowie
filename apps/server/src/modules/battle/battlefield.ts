import { isInBounds, sameHex, type HexCoord } from './hex-geometry.js'

/** A square rhombus of axial hexes with fixed impassable hexes. */
export interface Battlefield {
  size: number
  impassable: readonly HexCoord[]
}

export function isPassable(field: Battlefield, hex: HexCoord): boolean {
  return (
    isInBounds(hex, field.size) &&
    !field.impassable.some((blocked) => sameHex(blocked, hex))
  )
}
