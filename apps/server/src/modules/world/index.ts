import type {
  Coord,
  HeroId,
  ItemId,
  MapObject,
  ObjectId,
  ResourceType,
  TileView,
  TownId,
  UnitTypeId,
} from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'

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

export const coordKey: (coord: Coord) => string = () =>
  notImplemented('world.coordKey')

/** Chebyshev distance: a diagonal step counts as one. */
export const distance: (a: Coord, b: Coord) => number = () =>
  notImplemented('world.distance')

interface Range {
  minimum: number
  maximum: number
}

export interface MapRules {
  size: number
  obstaclePercent: number
  townCornerSize: number
  maxSeeds: number
  goldPiles: { count: number; amount: Range }
  woodPiles: { count: number; amount: Range }
  camps: {
    count: number
    guardStrength: Range
    rewards: readonly Readonly<Record<UnitTypeId, number>>[]
  }
  neutralGroups: {
    count: number
    strength: Range
    reward: Readonly<Record<ResourceType, number>>
  }
  items: { count: number }
}

export interface GeneratedWorld {
  world: World
  /** The seed that produced the map; differs from the first one after retries. */
  seed: number
  rngState: string
  /** In the order of the given town ids. */
  townPositions: readonly [Coord, Coord]
  items: readonly { id: ItemId; typeId: string }[]
}

/**
 * Tries up to `maxSeeds` seeds, starting with `firstSeed`, and throws when none
 * produces a valid map. On a valid map every object and both towns can be
 * reached from each town without crossing a guarded or town tile.
 */
export const generateWorld: (options: {
  rules: MapRules
  firstSeed: number
  townIds: readonly [TownId, TownId]
  unitStrength: Readonly<Record<UnitTypeId, number>>
}) => GeneratedWorld = () => notImplemented('world.generateWorld')

/**
 * INVALID_PATH for an empty path, a step that is not to one of the 8
 * neighbours, a step off the map, or a blocked tile that the player has
 * explored. Must not take unexplored obstacles into account in any way.
 */
export const validateRoute: (
  world: World,
  explored: CellSet,
  from: Coord,
  path: readonly Coord[],
) => Result<null> = () => notImplemented('world.validateRoute')

export type StepCheck =
  | { kind: 'blocked' }
  | { kind: 'occupied'; heroId: HeroId }
  | { kind: 'free'; object: { id: ObjectId; value: MapObject } | null }

/** What the next step meets on the current board. */
export const checkStep: (
  world: World,
  target: Coord,
  /** Active heroes by `coordKey` of their position. */
  heroPositions: ReadonlyMap<string, HeroId>,
) => StepCheck = () => notImplemented('world.checkStep')

export const objectAt: (
  world: World,
  coord: Coord,
) => { id: ObjectId; value: MapObject } | null = () =>
  notImplemented('world.objectAt')

export const removeObject: (world: World, id: ObjectId) => World = () =>
  notImplemented('world.removeObject')

/** For example a guard that lost units in a draw. Keeps the position. */
export const replaceObject: (
  world: World,
  id: ObjectId,
  value: MapObject,
) => World = () => notImplemented('world.replaceObject')

/**
 * Places one item per tile, in order, on the free tiles nearest to `origin`,
 * which comes first. A free tile is passable, has no object, and has no hero.
 * Ties break by row, then by column. Items without a tile are destroyed.
 */
export const dropItems: (
  world: World,
  origin: Coord,
  itemIds: readonly ItemId[],
  heroPositions: ReadonlyMap<string, HeroId>,
) => { world: World; destroyed: ItemId[] } = () =>
  notImplemented('world.dropItems')

/** Cells within `radius` of any centre, clipped to the map. */
export const visibleCells: (
  world: World,
  centres: readonly Coord[],
  radius: number,
) => CellSet = () => notImplemented('world.visibleCells')

/**
 * One entry per tile, row by row. Unknown tiles carry only their coordinates;
 * explored tiles add terrain; only visible tiles include an object.
 */
export const projectTiles: (
  world: World,
  explored: CellSet,
  visible: CellSet,
) => TileView[] = () => notImplemented('world.projectTiles')
