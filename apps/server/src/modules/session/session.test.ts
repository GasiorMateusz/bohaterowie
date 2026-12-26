import type { GameErrorCode } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import type { Result } from '../../kernel/index.js'
import {
  canStartMatch,
  clearLobbyReady,
  createSession,
  disconnect,
  endMatch,
  hasExpiredSeat,
  join,
  resume,
  seatOfConnection,
  setLobbyReady,
  startMatch,
  type Session,
} from './index.js'

const reconnectWindowMs = 60_000
const disconnectedAt = 1_000

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.violation.message)
  return result.value
}

function expectRejection(result: Result<unknown>, code: GameErrorCode): void {
  expect(result).toMatchObject({ ok: false, violation: { code } })
}

/** Every state built by these tests is frozen, so any mutation throws. */
function freeze(session: Session): Session {
  session.seats.forEach((seat) => Object.freeze(seat))
  Object.freeze(session.seats)
  return Object.freeze(session)
}

function newcomer(name: string) {
  return {
    playerId: name,
    resumeToken: `token-${name}`,
    connectionId: `connection-${name}`,
  }
}

function lobbyWith(...names: string[]): Session {
  return names.reduce(
    (session, name) => freeze(unwrap(join(session, newcomer(name))).session),
    freeze(createSession()),
  )
}

function readied(session: Session, ...names: string[]): Session {
  return names.reduce(
    (current, name) => freeze(unwrap(setLobbyReady(current, name, true))),
    session,
  )
}

function activeMatch(): Session {
  return freeze(startMatch(readied(lobbyWith('a', 'b'), 'a', 'b')))
}

function drop(
  session: Session,
  connectionId: string,
  now = disconnectedAt,
): Session {
  return freeze(disconnect(session, connectionId, { now, reconnectWindowMs }))
}

function resumeAs(
  session: Session,
  name: string,
  now: number,
  connectionId = `connection-${name}-2`,
) {
  return resume(session, { resumeToken: `token-${name}`, connectionId, now })
}

describe('join', () => {
  it('assigns seats in order', () => {
    const first = unwrap(join(createSession(), newcomer('a')))
    const second = unwrap(join(first.session, newcomer('b')))

    expect(first.seat).toEqual({
      ...newcomer('a'),
      seat: 0,
      lobbyReady: false,
      disconnectDeadline: null,
    })
    expect(second.seat.seat).toBe(1)
    expect(second.session.seats).toEqual([first.seat, second.seat])
  })

  it('takes the lowest free seat and keeps seats ordered', () => {
    const session = drop(lobbyWith('a', 'b'), 'connection-a')
    const { seat, session: joined } = unwrap(join(session, newcomer('c')))

    expect(seat.seat).toBe(0)
    expect(joined.seats.map(({ playerId }) => playerId)).toEqual(['c', 'b'])
  })

  it('refuses a third player in the lobby', () => {
    expectRejection(join(lobbyWith('a', 'b'), newcomer('c')), 'MATCH_FULL')
  })

  it('refuses a newcomer during a match while a player is disconnected', () => {
    const session = drop(activeMatch(), 'connection-a')

    expectRejection(join(session, newcomer('c')), 'MATCH_FULL')
  })

  it('refuses a newcomer after the end', () => {
    expectRejection(
      join(endMatch(activeMatch()), newcomer('c')),
      'MATCH_NOT_FOUND',
    )
  })
})

describe('leaving the lobby', () => {
  it('frees the seat together with its readiness', () => {
    const session = drop(readied(lobbyWith('a', 'b'), 'a', 'b'), 'connection-a')
    expect(session.seats.map(({ playerId }) => playerId)).toEqual(['b'])

    const rejoined = unwrap(join(session, newcomer('c')))
    expect(rejoined.seat.lobbyReady).toBe(false)
    expect(canStartMatch(rejoined.session)).toBe(false)
  })

  it('invalidates the token, also for the match that follows', () => {
    const lobby = drop(lobbyWith('a', 'b'), 'connection-a')
    expectRejection(resumeAs(lobby, 'a', 0), 'PLAYER_NOT_FOUND')

    const refilled = freeze(unwrap(join(lobby, newcomer('c'))).session)
    const match = startMatch(readied(refilled, 'b', 'c'))
    expectRejection(resumeAs(match, 'a', 0), 'PLAYER_NOT_FOUND')
  })
})

describe('disconnect during a match', () => {
  it('keeps the seat and starts the reconnect window', () => {
    const session = drop(activeMatch(), 'connection-a')

    expect(session.seats).toMatchObject([
      { playerId: 'a', connectionId: null, disconnectDeadline: 61_000 },
      {
        playerId: 'b',
        connectionId: 'connection-b',
        disconnectDeadline: null,
      },
    ])
  })

  it('does not extend the deadline on a repeated event', () => {
    const session = drop(activeMatch(), 'connection-a')

    expect(drop(session, 'connection-a', 30_000)).toBe(session)
  })

  it('ignores a connection without a seat', () => {
    const session = activeMatch()

    expect(drop(session, 'connection-unknown')).toBe(session)
  })

  it('starts no deadline after the end', () => {
    const session = drop(freeze(endMatch(activeMatch())), 'connection-a')

    expect(session.seats[0]).toMatchObject({
      connectionId: null,
      disconnectDeadline: null,
    })
  })
})

describe('resume', () => {
  it('returns the seat and clears the deadline after 59 s', () => {
    const session = drop(activeMatch(), 'connection-a')
    const result = unwrap(resumeAs(session, 'a', disconnectedAt + 59_000))

    expect(result.replacedConnectionId).toBeNull()
    expect(result.seat).toMatchObject({
      seat: 0,
      playerId: 'a',
      connectionId: 'connection-a-2',
      disconnectDeadline: null,
    })
    expect(seatOfConnection(result.session, 'connection-a-2')).toEqual(
      result.seat,
    )
    expect(hasExpiredSeat(result.session, disconnectedAt + 61_000)).toBe(false)
  })

  it.each([60_000, 61_000])(
    'fails %i ms after the disconnect even if the expiry was not processed',
    (elapsed) => {
      const session = drop(activeMatch(), 'connection-a')

      expectRejection(
        resumeAs(session, 'a', disconnectedAt + elapsed),
        'PLAYER_NOT_FOUND',
      )
    },
  )

  it('rejects an unknown token', () => {
    const session = drop(activeMatch(), 'connection-a')

    expectRejection(resumeAs(session, 'x', disconnectedAt), 'PLAYER_NOT_FOUND')
  })

  it('rejects a valid token in the lobby', () => {
    expectRejection(resumeAs(lobbyWith('a', 'b'), 'a', 0), 'PLAYER_NOT_FOUND')
  })

  it('rejects a valid token after the end', () => {
    const session = endMatch(drop(activeMatch(), 'connection-a'))

    expectRejection(resumeAs(session, 'a', disconnectedAt), 'MATCH_NOT_FOUND')
  })

  it('replaces an open connection, whose later disconnect is ignored', () => {
    const result = unwrap(resumeAs(activeMatch(), 'a', disconnectedAt))
    const session = freeze(result.session)

    expect(result.replacedConnectionId).toBe('connection-a')
    expect(seatOfConnection(session, 'connection-a')).toBeUndefined()
    expect(drop(session, 'connection-a')).toBe(session)
    expect(hasExpiredSeat(session, disconnectedAt + 61_000)).toBe(false)
  })

  it('allows another full window after a second disconnect', () => {
    const { session } = unwrap(
      resumeAs(drop(activeMatch(), 'connection-a'), 'a', 50_000),
    )
    const dropped = drop(freeze(session), 'connection-a-2', 55_000)

    expect(resumeAs(dropped, 'a', 114_999, 'connection-a-3').ok).toBe(true)
    expect(hasExpiredSeat(dropped, 114_999)).toBe(false)
    expect(hasExpiredSeat(dropped, 115_000)).toBe(true)
  })
})

describe('hasExpiredSeat', () => {
  it('uses the earliest deadline when both players are disconnected', () => {
    const oneGone = drop(activeMatch(), 'connection-b', 1_000)
    const bothGone = drop(oneGone, 'connection-a', 31_000)

    expect(hasExpiredSeat(bothGone, 60_999)).toBe(false)
    expect(hasExpiredSeat(bothGone, 61_000)).toBe(true)
  })

  it('is false after the end', () => {
    const session = endMatch(drop(activeMatch(), 'connection-a'))

    expect(hasExpiredSeat(session, 100_000)).toBe(false)
  })
})

describe('setLobbyReady', () => {
  it('sets and withdraws readiness', () => {
    const ready = readied(lobbyWith('a', 'b'), 'a')
    expect(ready.seats.map(({ lobbyReady }) => lobbyReady)).toEqual([
      true,
      false,
    ])

    const withdrawn = unwrap(setLobbyReady(ready, 'a', false))
    expect(withdrawn.seats[0]?.lobbyReady).toBe(false)
  })

  it('rejects a repeated value', () => {
    const session = readied(lobbyWith('a', 'b'), 'a')

    expectRejection(setLobbyReady(session, 'a', true), 'PLAYER_READY')
    expectRejection(setLobbyReady(session, 'b', false), 'ILLEGAL_ACTION')
  })

  it('rejects a player without a seat', () => {
    expectRejection(
      setLobbyReady(lobbyWith('a'), 'b', true),
      'PLAYER_NOT_FOUND',
    )
  })

  it('is available only in the lobby', () => {
    const match = activeMatch()

    expectRejection(setLobbyReady(match, 'a', true), 'INVALID_PHASE')
    expectRejection(setLobbyReady(endMatch(match), 'a', true), 'INVALID_PHASE')
  })
})

describe('clearLobbyReady', () => {
  it('withdraws the readiness of both players and keeps their seats', () => {
    const ready = readied(lobbyWith('a', 'b'), 'a', 'b')

    const cleared = clearLobbyReady(ready)

    expect(cleared.seats).toEqual(lobbyWith('a', 'b').seats)
    expect(canStartMatch(cleared)).toBe(false)
  })

  it('leaves a lobby without ready players as it is', () => {
    const lobby = lobbyWith('a')

    expect(clearLobbyReady(lobby)).toEqual(lobby)
  })
})

describe('starting a match', () => {
  it('needs two ready players', () => {
    expect(canStartMatch(createSession())).toBe(false)
    expect(canStartMatch(readied(lobbyWith('a'), 'a'))).toBe(false)
    expect(canStartMatch(readied(lobbyWith('a', 'b'), 'a'))).toBe(false)
    expect(canStartMatch(readied(lobbyWith('a', 'b'), 'b', 'a'))).toBe(true)
  })

  it('happens once', () => {
    const match = activeMatch()

    expect(match.phase).toBe('active')
    expect(canStartMatch(match)).toBe(false)
    expect(canStartMatch(endMatch(match))).toBe(false)
  })

  it('throws when the lobby is not ready or the match has ended', () => {
    expect(() => startMatch(lobbyWith('a', 'b'))).toThrow()
    expect(() => startMatch(endMatch(activeMatch()))).toThrow()
  })
})
