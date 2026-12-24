import type { MatchResult } from '@heroes/shared'
import type { PlayerId } from '@heroes/shared'
import type { GameState } from './game-state.js'

/** The first result is final: an ended match is returned unchanged. */
export function endMatch(state: GameState, result: MatchResult): GameState {
  return state.phase === 'ended' ? state : { ...state, phase: 'ended', result }
}

export function endByDisconnect(state: GameState): GameState {
  return endMatch(state, { winnerId: null, reason: 'disconnect' })
}

export function endBySurrender(
  state: GameState,
  playerId: PlayerId,
): GameState {
  const winnerId = Object.keys(state.players).find((id) => id !== playerId)
  return winnerId === undefined
    ? state
    : endMatch(state, { winnerId, reason: 'surrender' })
}
