import type { Coord, PlayerId } from '@heroes/shared'
import { visibleCells, type CellSet } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { heroesOf, requirePlayer, updatePlayer } from './state-access.js'

/** Only the active heroes of a player see; a town does not. */
export function visibleTo(
  state: GameState,
  playerId: PlayerId,
  { balance }: MatchRules,
): CellSet {
  const heroes = heroesOf(state, requirePlayer(state, playerId))
  return visibleCells(
    state.world,
    heroes.flatMap(({ position }) => (position === null ? [] : [position])),
    balance.visionRadius,
  )
}

/** Remembers what a hero sees from a position that it has just reached. */
export function exploreAround(
  state: GameState,
  playerId: PlayerId,
  position: Coord,
  { balance }: MatchRules,
): GameState {
  const player = requirePlayer(state, playerId)
  const seen = visibleCells(state.world, [position], balance.visionRadius)
  return updatePlayer(state, {
    ...player,
    explored: new Set([...player.explored, ...seen]),
  })
}
