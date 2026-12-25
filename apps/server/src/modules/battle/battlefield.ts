import { isInBounds, sameHex, type HexCoord } from './hex-geometry.js'

/** A rectangle of axial hexes (see `isInBounds`) with fixed impassable hexes. */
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
