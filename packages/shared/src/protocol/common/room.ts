import type { GamePhase, SeatIndex } from './entities.js'
import type { MatchSettings } from './match-settings.js'
import type { PlayerView } from './player-view.js'

export interface JoinOptions {
  resumeToken?: string
}

/**
 * A refused join carries one of these codes as the error message.
 * MATCH_FULL: both seats are taken. PLAYER_NOT_FOUND: the resume token is not
 * valid here. MATCH_NOT_FOUND: the match has ended.
 */
export type JoinRefusalCode =
  'MATCH_FULL' | 'PLAYER_NOT_FOUND' | 'MATCH_NOT_FOUND'

export interface PublicSeat {
  seat: SeatIndex
  connected: boolean
  ready: boolean
}

export interface PublicRoomState {
  /** Safe metadata for both players; no hidden map or opponent state. */
  phase: GamePhase
  playerCount: number
  /** Occupied seats only, ordered by seat. */
  seats: PublicSeat[]
  /** Those of the running match, or those that the next one will have. */
  settings: MatchSettings
  /** Starts at 0 in each room and rises with every change of the settings. */
  settingsRevision: number
}

export interface ClientSynchronizedState {
  public: PublicRoomState
  /** Synchronized only with its own client; absent until a match starts. */
  playerView?: PlayerView
}

/**
 * How the client reads ClientSynchronizedState from the Colyseus room state.
 *
 * A private view has a fixed shape, because ref ids that Colyseus gives to new
 * nested objects are room-wide and would reveal hidden changes. Structured
 * sections are therefore JSON strings. Only the recipient's own slot is filled;
 * in the other slot every field is undefined.
 */
export interface WireRoomState {
  phase: GamePhase
  playerCount: number
  seats: ArrayLike<PublicSeat>
  /** JSON-encoded MatchSettings. */
  settings: string
  settingsRevision: number
  playerView0?: WirePlayerView
  playerView1?: WirePlayerView
}

export interface WirePlayerView {
  matchId?: string
  phase?: GamePhase
  turn?: number
  week?: number
  viewVersion?: number
  /** One JSON-encoded TileView per tile, so that only changed tiles are sent. */
  tiles?: ArrayLike<string>
  /** JSON-encoded OwnPlayerView. */
  ownPlayer?: string
  /** JSON-encoded VisibleEnemyView[]. */
  visibleEnemies?: string
  /** JSON-encoded MatchResult; an empty string until the match ends. */
  result?: string
  /** JSON-encoded BattleView; an empty string without a battle. */
  battle?: string
}

export interface LocalSession {
  sessionId: string
  roomId: string
  resumeToken: string
}

export type GameRoomName = 'game'

/** Colyseus message type that carries every ClientCommandEnvelope. */
export type CommandMessageName = 'command'

/** WebSocket close code sent to a connection replaced by a resumed one. */
export type ConnectionReplacedCloseCode = 4100
