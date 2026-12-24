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
): Result<null> {
  if (path.length === 0) {
    return reject('INVALID_PATH', 'The route has no steps.')
  }
  let previous = from
  for (const step of path) {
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
    previous = step
  }
  return accept(null)
}

export type StepCheck =
  | { kind: 'blocked' }
  | { kind: 'occupied'; heroId: HeroId }
  | { kind: 'free'; object: { id: ObjectId; value: MapObject } | null }

/** What the next step meets on the current board. */
export function checkStep(
  world: World,
  target: Coord,
  /** Active heroes by `coordKey` of their position. */
  heroPositions: ReadonlyMap<string, HeroId>,
): StepCheck {
  const tile = tileAt(world, target)
  if (tile === undefined || tile.blocked) {
    return { kind: 'blocked' }
  }
  const heroId = heroPositions.get(coordKey(target))
  return heroId === undefined
    ? { kind: 'free', object: objectAt(world, target) }
    : { kind: 'occupied', heroId }
}
