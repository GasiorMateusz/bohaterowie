import type {
  BattleDroppedMessage,
  BattleEndedMessage,
  ClientCommand,
  CombatResolvedMessage,
  PlayerId,
  PlayerView,
} from '@heroes/shared'
import type { BalanceConfig } from '../../config/balance.js'
import type { GameState } from './game-state.js'

export type MatchCommand = Exclude<
  ClientCommand,
  { type: 'lobby.ready' | 'lobby.configure' | 'lobby.resetSettings' }
>

export interface MatchRules {
  balance: BalanceConfig
  /** Unpredictable ids; a sequential id would reveal hidden events. */
  createId: () => string
}

/** A message for one player; already limited to what that player may know. */
export interface PrivateMessage {
  playerId: PlayerId
  message: BattleDroppedMessage | CombatResolvedMessage | BattleEndedMessage
}

export interface MatchUpdate {
  state: GameState
  messages: PrivateMessage[]
}

/** The view version is added by the caller when the projection changes. */
export type PlayerProjection = Omit<PlayerView, 'viewVersion'>
