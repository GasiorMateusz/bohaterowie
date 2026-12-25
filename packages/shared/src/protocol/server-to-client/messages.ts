import type { MatchResult, UnitStack } from '../common/entities.js'
import type { GameError } from '../common/game-error.js'
import type { PlayerId } from '../common/ids.js'

/** The Colyseus message type equals the `type` field of the message. */
export type ServerMessage =
  | CommandRejectedMessage
  | CombatResolvedMessage
  | MatchEndedMessage
  | BattleEndedMessage

export interface CommandRejectedMessage {
  type: 'command.rejected'
  requestId: string
  error: GameError
}

export interface CombatResolvedMessage {
  type: 'combat.resolved'
  combatId: string
  outcome: 'win' | 'loss' | 'draw'
  /** Null for a draw and when neutral units win. */
  winnerId: PlayerId | null
  ownLosses: UnitStack[]
  /** Present only when the recipient could see the opposing army. */
  enemyLosses?: UnitStack[]
  continuation: 'stopped'
}

export interface MatchEndedMessage {
  type: 'match.ended'
  result: MatchResult
}

export interface BattleEndedMessage {
  type: 'battle.ended'
  battleId: string
  winner: 'attacker' | 'defender' | null
  reason: 'annihilation' | 'roundLimit' | 'retreat'
  ownLosses: { unitTypeId: string; count: number }[]
  enemyLosses: { unitTypeId: string; count: number }[]
}
