import type { MapObject, PlayerId } from '@heroes/shared'
import { coordKey, objectAt } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { visibleTo } from './vision.js'

/** A neutral group that still guards its tile: a fight starts when it is entered. */
export function isNeutralGroup(object: MapObject): boolean {
  if (object.kind === 'neutral') return !object.defeated
  if (object.kind === 'camp') return !object.cleared
  return false
}

/**
 * The keys of the visible tiles with a neutral group. A route goes around these
 * tiles, and it may end on one only as an intentional attack.
 */
export function visibleNeutralGroups(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): ReadonlySet<string> {
  const visible = visibleTo(state, playerId, rules)
  const keys = new Set<string>()
  for (const { coord } of state.world.tiles.flat()) {
    const key = coordKey(coord)
    const object = objectAt(state.world, coord)?.value
    if (visible.has(key) && object !== undefined && isNeutralGroup(object)) {
      keys.add(key)
    }
  }
  return keys
}
