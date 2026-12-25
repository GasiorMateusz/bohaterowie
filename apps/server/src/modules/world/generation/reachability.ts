import type { Coord, MapObject } from '@heroes/shared'
import { coordKey, tilesWithin, type CellSet, type World } from '../model.js'
import { objectAt } from '../objects.js'

/**
 * The cells a walker from `start` reaches over unblocked tiles, moving in eight
 * directions. With `guardsStop`, a camp, neutral group, or town is reached but
 * the walk does not continue past it: the walker would have to fight it first.
 * A passage holds a neutral group, so it stops the walk the same way.
 */
export function reachableCells(
  world: World,
  start: Coord,
  { guardsStop }: { guardsStop: boolean },
): CellSet {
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
      if (!guardsStop || object === null || !stopsWalk(object.value)) {
        toExpand.push(coord)
      }
    }
  }
  return reached
}

function stopsWalk(object: MapObject): boolean {
  return (
    object.kind === 'camp' ||
    object.kind === 'neutral' ||
    object.kind === 'town'
  )
}
