import type { GamePhase, PlayerId, SeatIndex } from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'

/** Identifies one network connection; a resumed player gets a new one. */
export type ConnectionId = string

export interface Seat {
  seat: SeatIndex
  playerId: PlayerId
  resumeToken: string
  /** Null while the player is disconnected during a match. */
  connectionId: ConnectionId | null
  /** Readiness in the lobby; readiness for a turn belongs to `turns`. */
  lobbyReady: boolean
  /** Clock time at which a disconnected player forfeits the match. */
  disconnectDeadline: number | null
}

export interface Session {
  phase: GamePhase
  /** Occupied seats only, ordered by seat. */
  seats: readonly Seat[]
}

export const createSession: () => Session = () =>
  notImplemented('session.createSession')

/**
 * Takes the lowest free seat. MATCH_FULL when both seats are taken or a match
 * is running, even if a player is disconnected; MATCH_NOT_FOUND after the end.
 */
export const join: (
  session: Session,
  newcomer: {
    playerId: PlayerId
    resumeToken: string
    connectionId: ConnectionId
  },
) => Result<{ session: Session; seat: Seat }> = () =>
  notImplemented('session.join')

/**
 * Gives a seat to a new connection during a match. PLAYER_NOT_FOUND for a
 * token that is unknown, used outside a match, or used at or after the
 * deadline; MATCH_NOT_FOUND after the end. An old connection that is still open
 * is returned so that the caller can close it.
 */
export const resume: (
  session: Session,
  request: { resumeToken: string; connectionId: ConnectionId; now: number },
) => Result<{
  session: Session
  seat: Seat
  replacedConnectionId: ConnectionId | null
}> = () => notImplemented('session.resume')

/**
 * In the lobby, releases the seat. During a match, keeps it and starts the
 * reconnect window. Returns the same session for a connection that holds no
 * seat, such as one that was already replaced.
 */
export const disconnect: (
  session: Session,
  connectionId: ConnectionId,
  options: { now: number; reconnectWindowMs: number },
) => Session = () => notImplemented('session.disconnect')

export const seatOfConnection: (
  session: Session,
  connectionId: ConnectionId,
) => Seat | undefined = () => notImplemented('session.seatOfConnection')

/**
 * INVALID_PHASE outside the lobby. When nothing would change: PLAYER_READY for
 * repeating "ready", ILLEGAL_ACTION for repeating "not ready".
 */
export const setLobbyReady: (
  session: Session,
  playerId: PlayerId,
  ready: boolean,
) => Result<Session> = () => notImplemented('session.setLobbyReady')

/** True in a lobby with two connected players who are both ready. */
export const canStartMatch: (session: Session) => boolean = () =>
  notImplemented('session.canStartMatch')

export const startMatch: (session: Session) => Session = () =>
  notImplemented('session.startMatch')

/** Ends the session and invalidates its tokens. */
export const endMatch: (session: Session) => Session = () =>
  notImplemented('session.endMatch')

/** True when a reconnect window has run out during a match. */
export const hasExpiredSeat: (session: Session, now: number) => boolean = () =>
  notImplemented('session.hasExpiredSeat')
