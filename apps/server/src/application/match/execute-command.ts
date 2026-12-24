import type { Coord, HeroId, PlayerId } from '@heroes/shared'
import {
  accept,
  notImplemented,
  reject,
  type Result,
} from '../../kernel/index.js'
import { markReady } from '../../modules/turns/index.js'
import { validateRoute } from '../../modules/world/index.js'
import { changeTurnWhenDone } from './change-turn.js'
import type { GameState } from './game-state.js'
import type { MatchCommand, MatchRules, MatchUpdate } from './match-types.js'
import { heroesOf, requirePlayer, updateHero } from './state-access.js'

/** Decides on a command during an active match; a rejection changes nothing. */
export function executeCommand(
  state: GameState,
  playerId: PlayerId,
  command: MatchCommand,
  rules: MatchRules,
): Result<MatchUpdate> {
  const next = apply(state, playerId, command, rules)
  return next.ok ? accept({ state: next.value, messages: [] }) : next
}

function apply(
  state: GameState,
  playerId: PlayerId,
  command: MatchCommand,
  rules: MatchRules,
): Result<GameState> {
  switch (command.type) {
    case 'hero.move':
      return startRoute(state, playerId, command.heroId, command.path)
    case 'turn.ready':
      return finishTurn(state, playerId, rules)
    case 'army.exchange':
    case 'town.recruit':
    case 'hero.buyBack':
      return notImplemented(`match command ${command.type}`)
  }
}

/**
 * Depends only on what the player knows. A hidden obstacle, hero, or object on
 * the route must not influence the answer: it stops the hero later.
 */
function startRoute(
  state: GameState,
  playerId: PlayerId,
  heroId: HeroId,
  path: Coord[],
): Result<GameState> {
  const player = requirePlayer(state, playerId)
  const hero = heroesOf(state, player).find(({ id }) => id === heroId)
  // One answer for unknown and enemy heroes, so that ids cannot be probed.
  if (hero === undefined || hero.position === null) {
    return reject('ILLEGAL_ACTION', 'This is not an active hero of yours')
  }
  if (state.turns.ready[playerId]) {
    return reject('PLAYER_READY', 'You have already ended this turn')
  }
  if (hero.activePath !== null) {
    return reject('ILLEGAL_ACTION', 'This hero is already on its way')
  }
  if (hero.movementRemaining <= 0) {
    return reject('INSUFFICIENT_MOVEMENT', 'This hero cannot move any further')
  }
  const route = validateRoute(state.world, player.explored, hero.position, path)
  return route.ok
    ? accept(updateHero(state, { ...hero, activePath: path }))
    : route
}

function finishTurn(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): Result<GameState> {
  const turns = markReady(state.turns, playerId)
  return turns.ok
    ? accept(changeTurnWhenDone({ ...state, turns: turns.value }, rules))
    : turns
}
