import type { PlayerId } from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'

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

export const startTurns: (playerIds: readonly PlayerId[]) => TurnState = () =>
  notImplemented('turns.startTurns')

/** PLAYER_READY when already ready: readiness cannot be withdrawn. */
export const markReady: (
  state: TurnState,
  playerId: PlayerId,
) => Result<TurnState> = () => notImplemented('turns.markReady')

export type TurnChange =
  /** Someone is not ready, or a route is still active. */
  | { kind: 'waiting' }
  | { kind: 'next'; state: TurnState; weekStarted: boolean }
  /** The last turn has ended; there is no next one. */
  | { kind: 'limitReached' }

export const changeTurn: (
  state: TurnState,
  hasActiveRoute: boolean,
  rules: TurnRules,
) => TurnChange = () => notImplemented('turns.changeTurn')
