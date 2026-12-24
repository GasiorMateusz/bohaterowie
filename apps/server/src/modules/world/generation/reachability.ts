import type { Coord, MapObject } from '@heroes/shared'
import { coordKey, tilesWithin, type CellSet, type World } from '../model.js'
import { objectAt } from '../objects.js'

/**
 * Whether each town can reach every object, including the other towns, without
 * crossing a guarded or town tile on the way.
 */
export function isEverythingReachable(world: World): boolean {
  const placed = world.tiles.flat().flatMap(({ coord }) => {
    const object = objectAt(world, coord)
    return object === null ? [] : [{ coord, value: object.value }]
  })
  return placed
    .filter(({ value }) => value.kind === 'town')
    .every((town) => {
      const reachable = reachableCells(world, town.coord)
      return placed.every(({ coord }) => reachable.has(coordKey(coord)))
    })
}

function reachableCells(world: World, start: Coord): CellSet {
  const reached = new Set([coordKey(start)])
  const toExpand = [start]
  for (const current of toExpand) {
    for (const { coord, blocked } of tilesWithin(world, current, 1)) {
      const key = coordKey(coord)
      if (blocked || reached.has(key)) {
        continue
      }
      reached.add(key)
      const object = objectAt(world, coord)
      if (object === null || !endsPassage(object.value)) {
        toExpand.push(coord)
      }
    }
  }
  return reached
}

function endsPassage(object: MapObject): boolean {
  return (
    object.kind === 'camp' ||
    object.kind === 'neutral' ||
    object.kind === 'town'
  )
}
