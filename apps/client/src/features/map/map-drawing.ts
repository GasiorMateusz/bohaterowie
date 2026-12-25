import { mountainShapeAt } from './mountain-shape.js'
import type {
  Army,
  Coord,
  MapObject,
  PlayerView,
  TileView,
} from '@heroes/shared'

export type TileLook = 'unknown' | 'obstacle' | 'forest' | 'ground'

export interface TileDrawing {
  coord: Coord
  look: TileLook
  /** Explored, but not in sight now. */
  isDimmed: boolean
  /**
   * Which neighbouring mountains touch this one, for a connected range; 0 for
   * other looks. See mountain-shape.ts.
   */
  mountainShape: number
}

export type MarkerLook =
  | 'gold'
  | 'wood'
  | 'camp'
  | 'neutral'
  | 'item'
  | 'ownTown'
  | 'enemyTown'
  | 'ownHero'
  | 'enemyHero'

export interface MarkerDrawing {
  /** Stable while the marker stands for the same thing. */
  key: string
  look: MarkerLook
  coord: Coord
  label: string
  /** The hero stands on a town and must leave it recognizable. */
  isOnTown: boolean
}

export interface MapDrawing {
  /** In tiles. */
  size: { width: number; height: number }
  tiles: TileDrawing[]
  /** In drawing order: towns, objects, then heroes. */
  markers: MarkerDrawing[]
}

/** Decides what the map shows; how it looks is up to the renderer. */
export function drawMap(view: PlayerView): MapDrawing {
  const towns = townMarkers(view)
  const townTiles = new Set(towns.map(({ coord }) => tileKey(coord)))
  const mountains = new Set(
    view.tiles.filter(isKnownObstacle).map(({ coord }) => tileKey(coord)),
  )
  return {
    size: mapSize(view.tiles),
    tiles: view.tiles.map((tile) => drawTile(tile, mountains)),
    markers: [
      ...towns,
      ...view.tiles.flatMap(objectMarkers),
      ...heroMarkers(view, townTiles),
    ],
  }
}

function mapSize(tiles: TileView[]): MapDrawing['size'] {
  const last = tiles.at(-1)
  return last === undefined
    ? { width: 0, height: 0 }
    : { width: last.coord.x + 1, height: last.coord.y + 1 }
}

function drawTile(tile: TileView, mountains: ReadonlySet<string>): TileDrawing {
  const look = tileLook(tile)
  return {
    coord: tile.coord,
    look,
    isDimmed: tile.visibility === 'explored',
    mountainShape:
      look === 'obstacle' ? mountainShapeAt(tile.coord, mountains) : 0,
  }
}

function tileLook(tile: TileView): TileLook {
  if (tile.visibility === 'unknown') return 'unknown'
  if (tile.blocked === true) return 'obstacle'
  return tile.terrain === 'forest' ? 'forest' : 'ground'
}

/** Only what the player has seen counts; unknown tiles are drawn black. */
function isKnownObstacle(tile: TileView): boolean {
  return tile.visibility !== 'unknown' && tile.blocked === true
}

/** The own town is always known; an enemy town only while it is in sight. */
function townMarkers(view: PlayerView): MarkerDrawing[] {
  const { town } = view.ownPlayer
  const markers = new Map([
    [town.id, townMarker(town.id, 'ownTown', town.position)],
  ])
  const addEnemyTown = (townId: string, coord: Coord) => {
    if (!markers.has(townId)) {
      markers.set(townId, townMarker(townId, 'enemyTown', coord))
    }
  }
  for (const enemy of view.visibleEnemies) {
    if (enemy.town) addEnemyTown(enemy.town.id, enemy.town.position)
  }
  for (const { coord, visibleObject } of view.tiles) {
    if (visibleObject?.kind === 'town') {
      addEnemyTown(visibleObject.townId, coord)
    }
  }
  return [...markers.values()]
}

function townMarker(
  townId: string,
  look: 'ownTown' | 'enemyTown',
  coord: Coord,
): MarkerDrawing {
  return { key: `town:${townId}`, look, coord, label: '', isOnTown: false }
}

function objectMarkers({ coord, visibleObject }: TileView): MarkerDrawing[] {
  if (visibleObject === undefined || visibleObject.kind === 'town') return []
  return [
    {
      key: `object:${tileKey(coord)}`,
      coord,
      isOnTown: false,
      ...describeObject(visibleObject),
    },
  ]
}

function describeObject(
  object: Exclude<MapObject, { kind: 'town' }>,
): Pick<MarkerDrawing, 'look' | 'label'> {
  switch (object.kind) {
    case 'resource':
      return { look: object.resource, label: String(object.amount) }
    case 'camp':
      return { look: 'camp', label: String(unitCount(object.guard)) }
    case 'neutral':
      return { look: 'neutral', label: String(unitCount(object.army)) }
    case 'item':
      return { look: 'item', label: '' }
  }
}

function heroMarkers(
  view: PlayerView,
  townTiles: ReadonlySet<string>,
): MarkerDrawing[] {
  const own = view.ownPlayer.heroes.flatMap((hero, index) =>
    hero.status === 'active' && hero.position !== null
      ? [
          {
            id: hero.id,
            look: 'ownHero' as const,
            coord: hero.position,
            label: String(index + 1),
          },
        ]
      : [],
  )
  const enemies = view.visibleEnemies.flatMap(({ heroes }) =>
    heroes.map((hero) => ({
      id: hero.id,
      look: 'enemyHero' as const,
      coord: hero.position,
      label: 'E',
    })),
  )
  return [...enemies, ...own].map(({ id, ...hero }) => ({
    ...hero,
    key: `hero:${id}`,
    isOnTown: townTiles.has(tileKey(hero.coord)),
  }))
}

function unitCount(army: Army): number {
  return army.stacks.reduce((sum, { count }) => sum + count, 0)
}

function tileKey({ x, y }: Coord): string {
  return `${x},${y}`
}
