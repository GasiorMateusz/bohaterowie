import type { Coord, MatchResult, UnitStack } from '../common/entities.js'
import type { GameError } from '../common/game-error.js'
import type { HeroId, PlayerId } from '../common/ids.js'

/** The Colyseus message type equals the `type` field of the message. */
export type ServerMessage =
  | CommandRejectedMessage
  | CombatResolvedMessage
  | MatchEndedMessage
  | BattleEndedMessage
  | BattleDroppedMessage
  | RoutePreviewMessage
  | MatchStartFailedMessage

/**
 * The answer to `hero.previewRoute`, sent only to the requester. The route
 * uses the requester's known tiles and reveals nothing else.
 */
export interface RoutePreviewMessage {
  type: 'route.preview'
  requestId: string
  heroId: HeroId
  target: Coord
  /** The steps in order; the first one is the first tile entered. */
  path: Coord[]
  /** The sum of the movement costs of the tiles on the path. */
  totalCost: number
}

/**
 * No map could be generated with the chosen settings. Sent to both players,
 * who stay in the lobby and are no longer ready.
 */
export interface MatchStartFailedMessage {
  type: 'match.startFailed'
}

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
  /** Absent when the recipient has no hero in the fight. */
  ownExperience?: number
  /** Present only with `enemyLosses` and when the opposing side has a hero. */
  enemyExperience?: number
  /** What the own surviving units received; absent without survivors. */
  ownUnitExperience?: number
  continuation: 'stopped'
}

export interface MatchEndedMessage {
  type: 'match.ended'
  result: MatchResult
}

/** Why a waiting attack did not start. Sent only to the player who queued it. */
export type BattleDropReason =
  'attackerGone' | 'targetGone' | 'targetEmpty' | 'notAdjacent' | 'noLayout'

export interface BattleDroppedMessage {
  type: 'battle.dropped'
  reason: BattleDropReason
}

export interface BattleEndedMessage {
  type: 'battle.ended'
  battleId: string
  winner: 'attacker' | 'defender' | null
  reason: 'annihilation' | 'roundLimit' | 'retreat'
  ownLosses: { unitTypeId: string; count: number }[]
  enemyLosses: { unitTypeId: string; count: number }[]
  /** Each is absent for a side without a hero. */
  ownExperience?: number
  enemyExperience?: number
  /** What the own surviving units received; absent without survivors. */
  ownUnitExperience?: number
}
