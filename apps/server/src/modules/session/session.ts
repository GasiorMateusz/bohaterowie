import type { GamePhase, PlayerId, SeatIndex } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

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

const seatIndexes: readonly SeatIndex[] = [0, 1]

export function createSession(): Session {
  return { phase: 'lobby', seats: [] }
}

/**
 * Takes the lowest free seat. MATCH_FULL when both seats are taken or a match
 * is running, even if a player is disconnected; MATCH_NOT_FOUND after the end.
 */
export function join(
  session: Session,
  newcomer: {
    playerId: PlayerId
    resumeToken: string
    connectionId: ConnectionId
  },
): Result<{ session: Session; seat: Seat }> {
  if (session.phase === 'ended') {
    return reject('MATCH_NOT_FOUND', 'The match has ended')
  }

  const freeSeat = seatIndexes.find((index) =>
    session.seats.every(({ seat }) => seat !== index),
  )
  if (session.phase === 'active' || freeSeat === undefined) {
    return reject('MATCH_FULL', 'The match already has two players')
  }

  const seat: Seat = {
    seat: freeSeat,
    playerId: newcomer.playerId,
    resumeToken: newcomer.resumeToken,
    connectionId: newcomer.connectionId,
    lobbyReady: false,
    disconnectDeadline: null,
  }
  const seats = [...session.seats, seat].sort((a, b) => a.seat - b.seat)
  return accept({ session: { ...session, seats }, seat })
}

/**
 * Gives a seat to a new connection during a match. PLAYER_NOT_FOUND for a
 * token that is unknown, used outside a match, or used at or after the
 * deadline; MATCH_NOT_FOUND after the end. An old connection that is still open
 * is returned so that the caller can close it.
 */
export function resume(
  session: Session,
  request: { resumeToken: string; connectionId: ConnectionId; now: number },
): Result<{
  session: Session
  seat: Seat
  replacedConnectionId: ConnectionId | null
}> {
  if (session.phase === 'ended') {
    return reject('MATCH_NOT_FOUND', 'The match has ended')
  }

  const current = session.seats.find(
    ({ resumeToken }) => resumeToken === request.resumeToken,
  )
  if (
    session.phase !== 'active' ||
    current === undefined ||
    isExpired(current, request.now)
  ) {
    return reject('PLAYER_NOT_FOUND', 'There is no seat to return to')
  }

  const seat: Seat = {
    ...current,
    connectionId: request.connectionId,
    disconnectDeadline: null,
  }
  return accept({
    session: replaceSeat(session, seat),
    seat,
    replacedConnectionId: current.connectionId,
  })
}

/**
 * In the lobby, releases the seat. During a match, keeps it and starts the
 * reconnect window. Returns the same session for a connection that holds no
 * seat, such as one that was already replaced.
 */
export function disconnect(
  session: Session,
  connectionId: ConnectionId,
  options: { now: number; reconnectWindowMs: number },
): Session {
  const seat = seatOfConnection(session, connectionId)
  if (seat === undefined) return session

  if (session.phase === 'lobby') {
    return {
      ...session,
      seats: session.seats.filter((other) => other !== seat),
    }
  }

  return replaceSeat(session, {
    ...seat,
    connectionId: null,
    disconnectDeadline:
      session.phase === 'active'
        ? options.now + options.reconnectWindowMs
        : null,
  })
}

export function seatOfConnection(
  session: Session,
  connectionId: ConnectionId,
): Seat | undefined {
  return session.seats.find((seat) => seat.connectionId === connectionId)
}

/**
 * INVALID_PHASE outside the lobby. When nothing would change: PLAYER_READY for
 * repeating "ready", ILLEGAL_ACTION for repeating "not ready".
 */
export function setLobbyReady(
  session: Session,
  playerId: PlayerId,
  ready: boolean,
): Result<Session> {
  if (session.phase !== 'lobby') {
    return reject('INVALID_PHASE', 'The match has already started')
  }

  const seat = session.seats.find((other) => other.playerId === playerId)
  if (seat === undefined) {
    return reject('PLAYER_NOT_FOUND', 'The player has no seat')
  }
  if (seat.lobbyReady === ready) {
    return ready
      ? reject('PLAYER_READY', 'You are already ready')
      : reject('ILLEGAL_ACTION', 'You are not ready yet')
  }

  return accept(replaceSeat(session, { ...seat, lobbyReady: ready }))
}

/** For a lobby whose players have to agree again. */
export function clearLobbyReady(session: Session): Session {
  return {
    ...session,
    seats: session.seats.map((seat) => ({ ...seat, lobbyReady: false })),
  }
}

/** True in a lobby with two connected players who are both ready. */
export function canStartMatch(session: Session): boolean {
  return (
    session.phase === 'lobby' &&
    session.seats.length === seatIndexes.length &&
    session.seats.every((seat) => seat.lobbyReady && seat.connectionId !== null)
  )
}

/** Throws unless `canStartMatch`; an ended session must never come back. */
export function startMatch(session: Session): Session {
  if (!canStartMatch(session)) {
    throw new Error('The match cannot start: the lobby is not ready')
  }
  return { ...session, phase: 'active' }
}

/** Ends the session and invalidates its tokens. */
export function endMatch(session: Session): Session {
  return { ...session, phase: 'ended' }
}

/** True when a reconnect window has run out during a match. */
export function hasExpiredSeat(session: Session, now: number): boolean {
  return (
    session.phase === 'active' &&
    session.seats.some((seat) => isExpired(seat, now))
  )
}

function isExpired(seat: Seat, now: number): boolean {
  return seat.disconnectDeadline !== null && now >= seat.disconnectDeadline
}

function replaceSeat(session: Session, replacement: Seat): Session {
  return {
    ...session,
    seats: session.seats.map((seat) =>
      seat.seat === replacement.seat ? replacement : seat,
    ),
  }
}
