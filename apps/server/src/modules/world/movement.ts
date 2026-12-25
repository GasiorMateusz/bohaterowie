import type { Coord, HeroId, MapObject, ObjectId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import {
  coordKey,
  distance,
  tileAt,
  type CellSet,
  type World,
} from './model.js'
import { objectAt } from './objects.js'

/**
 * INVALID_PATH for an empty path, a step that is not to one of the 8
 * neighbours, a step off the map, or a blocked tile that the player has
 * explored. Must not take unexplored obstacles into account in any way.
 */
export function validateRoute(
  world: World,
  explored: CellSet,
  from: Coord,
  path: readonly Coord[],
  /** Tiles that a route may only end on, such as visible neutral groups. */
  endOnly: ReadonlySet<string> = new Set(),
): Result<null> {
  if (path.length === 0) {
    return reject('INVALID_PATH', 'The route has no steps.')
  }
  let previous = from
  for (const [index, step] of path.entries()) {
    const tile = tileAt(world, step)
    if (tile === undefined) {
      return reject('INVALID_PATH', 'The route leaves the map.')
    }
    if (distance(previous, step) !== 1) {
      return reject(
        'INVALID_PATH',
        'Every step must lead to a neighbouring tile.',
      )
    }
    if (explored.has(coordKey(step)) && tile.blocked) {
      return reject('INVALID_PATH', 'The route crosses a known obstacle.')
    }
    if (index < path.length - 1 && endOnly.has(coordKey(step))) {
      return reject(
        'INVALID_PATH',
        'The route crosses a neutral group; choose the group to attack it.',
      )
    }
    previous = step
  }
  return accept(null)
}

/** `cost` is the points that entering the target tile takes. */
export type StepCheck =
  | { kind: 'blocked' }
  | { kind: 'occupied'; heroId: HeroId; cost: number }
  | {
      kind: 'free'
      cost: number
      object: { id: ObjectId; value: MapObject } | null
    }

/** What the next step meets on the current board. */
export function checkStep(
  world: World,
  target: Coord,
  /** Active heroes by `coordKey` of their position. */
  heroPositions: ReadonlyMap<string, HeroId>,
): StepCheck {
  const tile = tileAt(world, target)
  if (tile === undefined || tile.blocked || tile.movementCost === null) {
    return { kind: 'blocked' }
  }
  const cost = tile.movementCost
  const heroId = heroPositions.get(coordKey(target))
  return heroId === undefined
    ? { kind: 'free', cost, object: objectAt(world, target) }
    : { kind: 'occupied', heroId, cost }
}

/** The points that entering a passable tile costs. Throws for an impassable one. */
export function movementCostAt(world: World, coord: Coord): number {
  const cost = tileAt(world, coord)?.movementCost
  if (cost === null || cost === undefined) {
    throw new Error(`Tile ${coordKey(coord)} cannot be entered`)
  }
  return cost
}
