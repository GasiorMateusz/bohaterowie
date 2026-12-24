import type { Coord, PlayerId } from '@heroes/shared'
import { visibleCells } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { requirePlayer, updatePlayer } from './state-access.js'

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
