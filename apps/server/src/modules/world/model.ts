import type { Coord, MapObject, ObjectId } from '@heroes/shared'

export interface Tile {
  coord: Coord
  terrain: string
  blocked: boolean
  /** At most one map object per tile; heroes are not map objects. */
  objectId?: ObjectId
}

/** Never mutated: every change returns a new world. */
export interface World {
  size: number
  /** Indexed as tiles[y][x]. */
  tiles: readonly (readonly Tile[])[]
  /** Objects on the map. A collected or defeated object is removed. */
  objects: Readonly<Record<ObjectId, MapObject>>
}

/** Cells are identified by the result of `coordKey`. */
export type CellSet = ReadonlySet<string>

export function coordKey(coord: Coord): string {
  return `${coord.x},${coord.y}`
}

/** Chebyshev distance: a diagonal step counts as one. */
export function distance(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}

/** Undefined for coordinates that are not a tile of the map. */
export function tileAt(world: World, coord: Coord): Tile | undefined {
  return world.tiles[coord.y]?.[coord.x]
}

/** Tiles at most `radius` away from `centre`, including it; clipped to the map. */
export function tilesWithin(
  world: World,
  centre: Coord,
  radius: number,
): Tile[] {
  return world.tiles
    .slice(Math.max(0, centre.y - radius), centre.y + radius + 1)
    .flatMap((row) =>
      row.slice(Math.max(0, centre.x - radius), centre.x + radius + 1),
    )
}
