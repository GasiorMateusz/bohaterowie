import { unclaimed } from './zone-carving.js'
import { neighbours } from './grid.js'

/**
 * The distinct zone indices among the eight neighbours of a cell. A barrier
 * cell that touches exactly two zones is a candidate passage between them.
 */
export function touchingZones(
  size: number,
  owner: readonly number[],
  cell: number,
): ReadonlySet<number> {
  const zones = new Set<number>()
  for (const next of neighbours(size, cell, { diagonals: true })) {
    const zone = owner[next]
    if (zone !== undefined && zone !== unclaimed) {
      zones.add(zone)
    }
  }
  return zones
}
