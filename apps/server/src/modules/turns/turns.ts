import type { PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

export interface TurnState {
  /** Starts at 1. */
  turn: number
  /** Starts at 1. */
  week: number
  ready: Readonly<Record<PlayerId, boolean>>
}

export interface TurnRules {
  turnLimit: number
  turnsPerWeek: number
}

export type TurnChange =
  /** Someone is not ready, or a route is still active. */
  | { kind: 'waiting' }
  | { kind: 'next'; state: TurnState; weekStarted: boolean }
  /** The last turn has ended; there is no next one. */
  | { kind: 'limitReached' }

export function startTurns(playerIds: readonly PlayerId[]): TurnState {
  return { turn: 1, week: 1, ready: nobodyReady(playerIds) }
}

/** PLAYER_READY when already ready: readiness cannot be withdrawn. */
export function markReady(
  state: TurnState,
  playerId: PlayerId,
): Result<TurnState> {
  const ready = state.ready[playerId]
  if (ready === undefined) {
    return reject('PLAYER_NOT_FOUND', 'The player is not in this match')
  }
  if (ready) {
    return reject('PLAYER_READY', 'You have already ended this turn')
  }
  return accept({ ...state, ready: { ...state.ready, [playerId]: true } })
}

export function changeTurn(
  state: TurnState,
  hasActiveRoute: boolean,
  rules: TurnRules,
): TurnChange {
  const everyoneReady = Object.values(state.ready).every(Boolean)
  if (!everyoneReady || hasActiveRoute) return { kind: 'waiting' }
  if (state.turn >= rules.turnLimit) return { kind: 'limitReached' }

  const turn = state.turn + 1
  const week = Math.ceil(turn / rules.turnsPerWeek)
  return {
    kind: 'next',
    state: { turn, week, ready: nobodyReady(Object.keys(state.ready)) },
    weekStarted: week > state.week,
  }
}

function nobodyReady(playerIds: readonly PlayerId[]): TurnState['ready'] {
  return Object.fromEntries(playerIds.map((playerId) => [playerId, false]))
}
