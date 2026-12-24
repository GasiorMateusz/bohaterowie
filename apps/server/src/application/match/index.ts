import type {
  ClientCommand,
  CombatResolvedMessage,
  MatchId,
  PlayerId,
  PlayerView,
} from '@heroes/shared'
import type { BalanceConfig } from '../../config/balance.js'
import { notImplemented, type Result } from '../../kernel/index.js'
import type { GameState } from './game-state.js'

export type { GameState, MatchPlayer } from './game-state.js'

export type MatchCommand = Exclude<ClientCommand, { type: 'lobby.ready' }>

export interface MatchRules {
  balance: BalanceConfig
  /** Unpredictable ids; a sequential id would reveal hidden battles. */
  createId: () => string
}

/** A message for one player; already limited to what that player may know. */
export interface PrivateMessage {
  playerId: PlayerId
  message: CombatResolvedMessage
}

export interface MatchUpdate {
  state: GameState
  messages: PrivateMessage[]
}

/** Players are given in seat order. */
export const createMatch: (
  options: {
    matchId: MatchId
    playerIds: readonly [PlayerId, PlayerId]
    firstSeed: number
  },
  rules: MatchRules,
) => GameState = () => notImplemented('match.createMatch')

export const executeCommand: (
  state: GameState,
  playerId: PlayerId,
  command: MatchCommand,
  rules: MatchRules,
) => Result<MatchUpdate> = () => notImplemented('match.executeCommand')

/** One movement tick: at most one step for each active route. */
export const advanceRoutes: (
  state: GameState,
  rules: MatchRules,
) => MatchUpdate = () => notImplemented('match.advanceRoutes')

/** Ends the match in a draw; an already ended match stays unchanged. */
export const endByDisconnect: (state: GameState) => GameState = () =>
  notImplemented('match.endByDisconnect')

/** The view version is added by the caller when the projection changes. */
export type PlayerProjection = Omit<PlayerView, 'viewVersion'>

export const projectPlayer: (
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
) => PlayerProjection = () => notImplemented('match.projectPlayer')
