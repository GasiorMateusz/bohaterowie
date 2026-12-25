import type { Coord, TileView } from '@heroes/shared'
import { coordKey, tilesWithin, type CellSet, type World } from './model.js'
import { objectAt } from './objects.js'

/** Cells within `radius` of any centre, clipped to the map. */
export function visibleCells(
  world: World,
  centres: readonly Coord[],
  radius: number,
): CellSet {
  return new Set(
    centres.flatMap((centre) =>
      tilesWithin(world, centre, radius).map((tile) => coordKey(tile.coord)),
    ),
  )
}

/**
 * One entry per tile, row by row. Unknown tiles carry only their coordinates;
 * explored tiles add terrain; only visible tiles include an object.
 */
export function projectTiles(
  world: World,
  explored: CellSet,
  visible: CellSet,
): TileView[] {
  return world.tiles.flat().map(({ coord, terrain, blocked, movementCost }) => {
    const key = coordKey(coord)
    // The cost is part of what a discovered tile shows, so it is sent only then.
    const cost = movementCost === null ? {} : { movementCost }
    if (visible.has(key)) {
      const object = objectAt(world, coord)
      return {
        coord,
        visibility: 'visible',
        terrain,
        blocked,
        ...cost,
        ...(object === null ? {} : { visibleObject: object.value }),
      }
    }
    return explored.has(key)
      ? { coord, visibility: 'explored', terrain, blocked, ...cost }
      : { coord, visibility: 'unknown' }
  })
}
