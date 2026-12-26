import type { Hero, HeroId, PlayerId, OwnTown, TownId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import type { GameState } from './game-state.js'
import { heroesOf, requirePlayer, townOf } from './state-access.js'

/*
 * Ids in a command come from a client. An unknown id and an id of the opponent
 * get the same answer, so that nobody can find out which ids exist. Check
 * ownership before anything else about a command.
 */

export function ownHero(
  state: GameState,
  playerId: PlayerId,
  heroId: HeroId,
): Result<Hero> {
  const heroes = heroesOf(state, requirePlayer(state, playerId))
  const hero = heroes.find(({ id }) => id === heroId)
  return hero === undefined ? notYours() : accept(hero)
}

export function ownTown(
  state: GameState,
  playerId: PlayerId,
  townId: TownId,
): Result<OwnTown> {
  const town = townOf(state, requirePlayer(state, playerId))
  return town.id === townId ? accept(town) : notYours()
}

/**
 * Commands that act on the turn need it to be open. `turn.ready` checks by
 * itself, and level points can be spent at any time.
 */
export function checkTurnIsOpen(
  state: GameState,
  playerId: PlayerId,
): Result<null> {
  return state.turns.ready[playerId]
    ? reject('PLAYER_READY', 'You have already ended this turn')
    : accept(null)
}

function notYours(): Result<never> {
  return reject('ILLEGAL_ACTION', 'You have no such hero or town')
}
