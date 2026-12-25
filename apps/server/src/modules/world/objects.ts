import type { Coord, HeroId, ItemId, MapObject, ObjectId } from '@heroes/shared'
import { coordKey, distance, tileAt, type Tile, type World } from './model.js'

export function objectAt(
  world: World,
  coord: Coord,
): { id: ObjectId; value: MapObject } | null {
  const id = tileAt(world, coord)?.objectId
  return id === undefined ? null : { id, value: requireObject(world, id) }
}

export function removeObject(world: World, id: ObjectId): World {
  requireObject(world, id)
  return {
    ...world,
    tiles: replaceTile(
      world,
      (tile) => tile.objectId === id,
      ({ coord, terrain, blocked, zoneId, biome, movementCost }) => ({
        coord,
        terrain,
        blocked,
        zoneId,
        biome,
        movementCost,
      }),
    ),
    objects: Object.fromEntries(
      Object.entries(world.objects).filter(([other]) => other !== id),
    ),
  }
}

/** For example a guard that lost units in a draw. Keeps the position. */
export function replaceObject(
  world: World,
  id: ObjectId,
  value: MapObject,
): World {
  requireObject(world, id)
  return { ...world, objects: { ...world.objects, [id]: value } }
}

/**
 * Places one item per tile, in order, on the free tiles nearest to `origin`,
 * which comes first. A free tile is passable, has no object, and has no hero.
 * Ties break by row, then by column. Items without a tile are destroyed.
 */
export function dropItems(
  world: World,
  origin: Coord,
  itemIds: readonly ItemId[],
  heroPositions: ReadonlyMap<string, HeroId>,
): { world: World; destroyed: ItemId[] } {
  const freeTiles = world.tiles
    .flat()
    .filter(
      (tile) =>
        !tile.blocked &&
        tile.objectId === undefined &&
        !heroPositions.has(coordKey(tile.coord)),
    )
    .sort(
      (a, b) =>
        distance(origin, a.coord) - distance(origin, b.coord) ||
        a.coord.y - b.coord.y ||
        a.coord.x - b.coord.x,
    )

  let current = world
  const destroyed: ItemId[] = []
  for (const [index, itemId] of itemIds.entries()) {
    const tile = freeTiles[index]
    if (tile === undefined) {
      destroyed.push(itemId)
    } else {
      current = addObject(current, tile, { kind: 'item', itemId })
    }
  }
  return { world: current, destroyed }
}

function addObject(world: World, target: Tile, value: MapObject): World {
  const id = unusedObjectId(world)
  return {
    ...world,
    tiles: replaceTile(
      world,
      (tile) => tile === target,
      (tile) => ({ ...tile, objectId: id }),
    ),
    objects: { ...world.objects, [id]: value },
  }
}

function unusedObjectId(world: World): ObjectId {
  let number = 1
  while (Object.hasOwn(world.objects, `object-${number}`)) {
    number += 1
  }
  return `object-${number}`
}

function replaceTile(
  world: World,
  matches: (tile: Tile) => boolean,
  change: (tile: Tile) => Tile,
): World['tiles'] {
  return world.tiles.map((row) =>
    row.some(matches)
      ? row.map((tile) => (matches(tile) ? change(tile) : tile))
      : row,
  )
}

function requireObject(world: World, id: ObjectId): MapObject {
  const value = world.objects[id]
  if (value === undefined) {
    throw new Error(`The world has no object "${id}"`)
  }
  return value
}
