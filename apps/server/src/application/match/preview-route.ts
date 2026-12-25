import type { Coord, HeroId, PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { findShortestRoute, routeCost } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { ownHero } from './ownership.js'
import { visibleNeutralGroups } from './neutral-groups.js'
import { requirePlayer } from './state-access.js'

export interface RoutePreview {
  heroId: HeroId
  target: Coord
  path: Coord[]
  totalCost: number
}

/**
 * The shortest route, in steps, from the player's hero to a target (FR-016). It
 * goes around known obstacles and visible neutral groups, which are obstacles
 * unless they are the target itself. Undiscovered tiles are assumed open. The
 * answer depends only on what the player knows, and it changes no state.
 */
export function previewRoute(
  state: GameState,
  playerId: PlayerId,
  { heroId, target }: { heroId: HeroId; target: Coord },
  rules: MatchRules,
): Result<RoutePreview> {
  const owned = ownHero(state, playerId, heroId)
  if (!owned.ok) return owned
  const hero = owned.value
  if (hero.position === null) {
    return reject('ILLEGAL_ACTION', 'This hero is not on the map')
  }
  const { explored } = requirePlayer(state, playerId)
  const avoid = visibleNeutralGroups(state, playerId, rules)
  const quote = findShortestRoute(
    state.world,
    explored,
    hero.position,
    target,
    avoid,
  )
  if (quote === null) {
    return reject('INVALID_PATH', 'No known route reaches this tile')
  }
  return accept({
    heroId,
    target,
    path: quote.path,
    totalCost: routeCost(state.world, explored, quote.path),
  })
}
