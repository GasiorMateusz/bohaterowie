import type { PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { validateRoute } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchCommand } from './match-types.js'
import { lockedHeroIds } from '../battle/index.js'
import { checkTurnIsOpen, ownHero } from './ownership.js'
import { requirePlayer, updateHero } from './state-access.js'

/**
 * Depends only on what the player knows. A hidden obstacle, hero, or object on
 * the route must not influence the answer: it stops the hero later.
 */
export function startRoute(
  state: GameState,
  playerId: PlayerId,
  { heroId, path }: Extract<MatchCommand, { type: 'hero.move' }>,
): Result<GameState> {
  const owned = ownHero(state, playerId, heroId)
  if (!owned.ok) return owned
  const hero = owned.value
  if (hero.position === null) {
    return reject('ILLEGAL_ACTION', 'This hero is not on the map')
  }
  if (lockedHeroIds(state).has(heroId)) {
    return reject('ILLEGAL_ACTION', 'This hero is in a battle')
  }
  const turn = checkTurnIsOpen(state, playerId)
  if (!turn.ok) return turn
  if (hero.activePath !== null) {
    return reject('ILLEGAL_ACTION', 'This hero is already on its way')
  }
  if (hero.movementRemaining <= 0) {
    return reject('INSUFFICIENT_MOVEMENT', 'This hero cannot move any further')
  }
  const { explored } = requirePlayer(state, playerId)
  const route = validateRoute(state.world, explored, hero.position, path)
  return route.ok
    ? accept(updateHero(state, { ...hero, activePath: path }))
    : route
}
