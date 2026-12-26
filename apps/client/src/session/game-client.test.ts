import type {
  ClientSynchronizedState,
  LocalSession,
  PlayerView,
  PublicSeat,
} from '@heroes/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { displayMatchSettings } from '../app/display-balance.js'
import { describeLobby } from '../features/lobby/lobby-view-model.js'
import { FakeConnection, FakeGateway } from '../dev/fake-gateway.js'
import { createFixtureView } from '../dev/fixture-view.js'
import type { ConnectResult } from '../network/index.js'
import {
  GameClient,
  reconnectGraceMs,
  retryDelayMs,
  seatReleaseMs,
} from './game-client.js'

const reconnectWindowMs = 60_000
const stored: LocalSession = {
  sessionId: 'session-stored',
  roomId: 'room-stored',
  resumeToken: 'token-stored',
}
const unreachable: ConnectResult = { kind: 'unreachable' }
const tokenRefused: ConnectResult = {
  kind: 'refused',
  code: 'PLAYER_NOT_FOUND',
}
const roomGone: ConnectResult = { kind: 'refused', code: 'MATCH_NOT_FOUND' }
const full: ConnectResult = { kind: 'refused', code: 'MATCH_FULL' }

function lobby(...ready: boolean[]): ClientSynchronizedState {
  const seats = ready.map((isReady, index): PublicSeat => ({
    seat: index === 0 ? 0 : 1,
    connected: true,
    ready: isReady,
  }))
  return {
    public: {
      phase: 'lobby',
      playerCount: seats.length,
      seats,
      settings: displayMatchSettings.defaults,
      settingsRevision: 0,
    },
  }
}

function changed(
  state: ClientSynchronizedState,
  settingsRevision: number,
  turnLimit = 25,
): ClientSynchronizedState {
  const { public: room } = state
  return {
    ...state,
    public: {
      ...room,
      settings: { ...room.settings, turnLimit },
      settingsRevision,
    },
  }
}

function match(playerView: PlayerView): ClientSynchronizedState {
  return {
    public: { ...lobby(false, false).public, phase: playerView.phase },
    playerView,
  }
}

describe('GameClient', () => {
  let gateway: FakeGateway
  let saved: LocalSession | null
  let client: GameClient

  beforeEach(() => {
    vi.useFakeTimers()
    gateway = new FakeGateway()
    saved = null
    client = new GameClient({
      gateway,
      sessions: {
        load: () => saved,
        save: (session) => {
          saved = session
        },
        clear: () => {
          saved = null
        },
      },
      reconnectWindowMs,
    })
  })
  afterEach(() => vi.useRealTimers())

  const state = () => client.store.getState()
  const requests = () => gateway.attempts.map(({ request }) => request)
  const flush = () => vi.advanceTimersByTimeAsync(0)

  async function answer(result: ConnectResult): Promise<void> {
    const attempt = gateway.attempts.at(-1)
    if (attempt === undefined) throw new Error('No attempt to answer')
    attempt.settle(result)
    await flush()
  }

  async function connect(name: string): Promise<FakeConnection> {
    const connection = new FakeConnection(name)
    await answer({ kind: 'connected', connection })
    return connection
  }

  async function enterLobby(): Promise<FakeConnection> {
    client.start()
    const connection = await connect('a')
    connection.receiveState(lobby(false))
    return connection
  }

  async function enterMatch(): Promise<FakeConnection> {
    const connection = await enterLobby()
    connection.receiveState(match(createFixtureView()))
    return connection
  }

  describe('starting', () => {
    it('joins as a new player and stores the session at once', async () => {
      client.start()
      expect(state().status.kind).toBe('connecting')
      expect(requests()).toEqual([{ kind: 'join' }])

      const connection = await connect('a')
      expect(saved).toEqual(connection.session)
      connection.receiveState(lobby(false))
      expect(state().status).toEqual({ kind: 'lobby' })
    })

    it('resumes a stored session after a refresh', async () => {
      saved = stored
      client.start()
      expect(requests()).toEqual([{ kind: 'resume', session: stored }])

      const connection = await connect('b')
      connection.receiveState(match(createFixtureView()))
      expect(state().status).toEqual({ kind: 'match' })
      expect(saved).toEqual(connection.session)
    })

    it('forgets the session of a room that is gone and joins afresh exactly once', async () => {
      saved = stored
      client.start()
      await answer(roomGone)

      expect(saved).toBeNull()
      expect(requests()).toEqual([
        { kind: 'resume', session: stored },
        { kind: 'join' },
      ])
      await answer(full)
      await vi.advanceTimersByTimeAsync(120_000)
      expect(gateway.attempts).toHaveLength(2)
      expect(state().status).toEqual({ kind: 'refused', code: 'MATCH_FULL' })
    })

    it('keeps the session while the server is unreachable', async () => {
      saved = stored
      client.start()
      for (let attempt = 0; attempt < 100; attempt += 1) {
        await answer(unreachable)
        await vi.advanceTimersByTimeAsync(retryDelayMs)
      }

      expect(saved).toEqual(stored)
      expect(state().status).toEqual({
        kind: 'connecting',
        resuming: true,
        unreachable: true,
      })
      expect(gateway.attempts).toHaveLength(101)
      expect(gateway.attempts.at(-1)?.request.kind).toBe('resume')
    })

    it('joins again only on request when the game is full', async () => {
      client.start()
      await answer(full)
      client.tryAgain()
      expect(state().status.kind).toBe('connecting')
      expect(gateway.attempts).toHaveLength(2)
    })
  })

  describe('changing a setting', () => {
    it('waits for a new revision, whatever values it shows', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.configure', changes: { turnLimit: 25 } })

      connection.receiveState(lobby(false, false))
      expect(state().pending).not.toBeNull()

      // The other player overwrote the same setting in the same patch.
      connection.receiveState(changed(lobby(false, false), 2, 30))
      expect(state().pending).toBeNull()
    })

    it('waits for a new revision after a reset', async () => {
      const connection = await enterLobby()
      connection.receiveState(changed(lobby(false), 1))
      client.send({ type: 'lobby.resetSettings' })

      connection.receiveState(changed(lobby(false, false), 1))
      expect(state().pending).not.toBeNull()
      connection.receiveState(changed(lobby(false, false), 2, 15))
      expect(state().pending).toBeNull()
    })
  })

  describe('a new settings revision', () => {
    it('withdraws local readiness and says that the settings changed', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
      connection.receiveState(lobby(true, false))
      expect(state().lobbyReady).toBe(true)

      connection.receiveState(changed(lobby(false, false), 1))
      expect(state().lobbyReady).toBe(false)
      expect(state().settingsChanged).toBe(true)

      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 1 })
      expect(state().settingsChanged).toBe(false)
    })

    // The server rejects such a Ready, or has already withdrawn it.
    it.each([true, false])(
      'ends the wait of a Ready for the old settings (%s)',
      async (ready) => {
        const connection = await enterLobby()
        client.send({ type: 'lobby.ready', ready, settingsRevision: 0 })

        connection.receiveState(changed(lobby(false, true), 1))
        expect(state().pending).toBeNull()
        expect(state().lobbyReady).toBe(false)
      },
    )

    it('is not news to a player who has just joined', async () => {
      client.start()
      const connection = await connect('a')
      connection.receiveState(changed(lobby(false), 4))

      expect(state().settingsChanged).toBe(false)
    })
  })

  describe('a match that cannot start', () => {
    const ready = {
      type: 'lobby.ready',
      ready: true,
      settingsRevision: 0,
    } as const

    it('withdraws readiness and says why until the next command', async () => {
      const connection = await enterLobby()
      client.send(ready)
      // The other seat still shows ready, which confirms our Ready early.
      connection.receiveState(lobby(false, true))
      expect(state().lobbyReady).toBe(true)

      connection.receiveMessage({ type: 'match.startFailed' })
      expect(state().lobbyReady).toBe(false)
      expect(describeLobby(state())?.notice).toBe(
        'No map could be made with these settings. Change them and try again.',
      )

      client.send(ready)
      expect(state().startFailed).toBe(false)
    })

    it('ends the wait of the Ready that started it', async () => {
      const connection = await enterLobby()
      client.send(ready)

      connection.receiveMessage({ type: 'match.startFailed' })
      expect(state().pending).toBeNull()
      expect(state().lobbyReady).toBe(false)
    })

    it('is over once the settings change', async () => {
      const connection = await enterLobby()
      connection.receiveState(lobby(false, false))
      connection.receiveMessage({ type: 'match.startFailed' })

      connection.receiveState(changed(lobby(false, false), 1))
      expect(state().startFailed).toBe(false)
    })
  })

  describe('losing the connection in the lobby', () => {
    it('joins afresh, not ready, after the old seat is refused', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
      connection.receiveState(lobby(true))
      expect(state().lobbyReady).toBe(true)

      connection.close(1006)
      expect(state().status.kind).toBe('connecting')
      await vi.advanceTimersByTimeAsync(retryDelayMs)
      expect(requests().at(-1)).toEqual({
        kind: 'resume',
        session: connection.session,
      })
      await answer(tokenRefused)
      expect(requests().at(-1)).toEqual({ kind: 'join' })

      const next = await connect('b')
      next.receiveState(lobby(false))
      expect(state().status).toEqual({ kind: 'lobby' })
      expect(state().lobbyReady).toBe(false)
      expect(saved).toEqual(next.session)
    })

    it('returns to a match that started as the connection broke', async () => {
      const connection = await enterLobby()
      connection.close(1006)
      await vi.advanceTimersByTimeAsync(retryDelayMs)
      const next = await connect('b')
      next.receiveState(match(createFixtureView()))
      expect(state().status).toEqual({ kind: 'match' })
    })

    it('waits for its own former seat before it calls the game full', async () => {
      const connection = await enterLobby()
      const closedAt = Date.now()
      connection.close(1006)
      await vi.advanceTimersByTimeAsync(retryDelayMs)
      while (Date.now() < closedAt + seatReleaseMs) {
        expect(requests().at(-1)?.kind).toBe('resume')
        await answer(tokenRefused)
        expect(requests().at(-1)).toEqual({ kind: 'join' })
        await answer(full)
        expect(state().status.kind).toBe('connecting')
        expect(saved).toEqual(connection.session)
        await vi.advanceTimersByTimeAsync(retryDelayMs)
      }

      await answer(tokenRefused)
      await answer(full)
      expect(state().status).toEqual({ kind: 'refused', code: 'MATCH_FULL' })
      expect(saved).toBeNull()
      const { length } = gateway.attempts
      await vi.advanceTimersByTimeAsync(120_000)
      expect(gateway.attempts).toHaveLength(length)
    })

    // The server may still count us as present and ready, so the match can start
    // after it has refused our token in the lobby.
    it.each(['the connection broke', 'the page was loaded again'])(
      'returns to a match that starts with its former seat after %s',
      async (cause) => {
        let session = stored
        if (cause === 'the connection broke') {
          const connection = await enterLobby()
          session = connection.session
          connection.close(1006)
          await vi.advanceTimersByTimeAsync(retryDelayMs)
        } else {
          saved = stored
          client.start()
        }
        await answer(tokenRefused)
        await answer(full)
        await vi.advanceTimersByTimeAsync(retryDelayMs)
        expect(requests().at(-1)).toEqual({ kind: 'resume', session })

        const next = await connect('b')
        next.receiveState(match(createFixtureView()))
        expect(state().status).toEqual({ kind: 'match' })
        expect(saved).toEqual(next.session)
      },
    )
  })

  describe('losing the connection in a match', () => {
    it('keeps the last view and resumes with the current session', async () => {
      const connection = await enterMatch()
      const lastView = state().view
      connection.close(1006)
      expect(state().status).toEqual({ kind: 'reconnecting' })
      expect(state().view).toBe(lastView)

      await vi.advanceTimersByTimeAsync(retryDelayMs)
      expect(requests().at(-1)).toEqual({
        kind: 'resume',
        session: connection.session,
      })
      const next = await connect('b')
      expect(state().status).toEqual({ kind: 'reconnecting' })
      next.receiveState(match(createFixtureView({ viewVersion: 20 })))
      expect(state().status).toEqual({ kind: 'match' })
      expect(state().view?.viewVersion).toBe(20)
    })

    it('gives up only after the reconnect window', async () => {
      const connection = await enterMatch()
      connection.close(1006)
      await vi.advanceTimersByTimeAsync(retryDelayMs)

      vi.setSystemTime(Date.now() + reconnectWindowMs)
      await answer(unreachable)
      expect(state().status).toEqual({ kind: 'reconnecting' })
      expect(saved).toEqual(connection.session)

      await vi.advanceTimersByTimeAsync(retryDelayMs)
      vi.setSystemTime(Date.now() + reconnectGraceMs)
      await answer(unreachable)
      expect(state().status).toEqual({ kind: 'ended', result: null })
      expect(saved).toBeNull()
      const { length } = gateway.attempts
      await vi.advanceTimersByTimeAsync(120_000)
      expect(gateway.attempts).toHaveLength(length)
    })

    it('stops at a refusal and offers the lobby', async () => {
      const connection = await enterMatch()
      connection.close(1006)
      await vi.advanceTimersByTimeAsync(retryDelayMs)
      await answer({ kind: 'refused', code: 'MATCH_NOT_FOUND' })
      await vi.advanceTimersByTimeAsync(120_000)

      expect(gateway.attempts).toHaveLength(2)
      expect(state().status).toEqual({ kind: 'ended', result: null })
      expect(saved).toBeNull()

      client.returnToLobby()
      expect(requests().at(-1)).toEqual({ kind: 'join' })
      expect(state().view).toBeNull()
    })

    it('retries at once when the network or the page comes back', async () => {
      const connection = await enterMatch()
      client.checkConnection()
      expect(connection.healthChecks).toBe(1)

      connection.close(1006)
      client.checkConnection()
      expect(gateway.attempts).toHaveLength(2)
      client.checkConnection()
      await vi.advanceTimersByTimeAsync(retryDelayMs)
      expect(gateway.attempts).toHaveLength(2)
    })
  })

  describe('a seat taken over by another tab', () => {
    it('does not reconnect until the player asks for it', async () => {
      const connection = await enterMatch()
      connection.close(4100)
      client.checkConnection()
      await vi.advanceTimersByTimeAsync(120_000)

      expect(state().status).toEqual({ kind: 'replaced' })
      expect(gateway.attempts).toHaveLength(1)
      expect(saved).toEqual(connection.session)

      client.takeSeatBack()
      expect(requests().at(-1)).toEqual({
        kind: 'resume',
        session: connection.session,
      })
    })
  })

  describe('the end of a match', () => {
    const result = { winnerId: 'player-1', reason: 'town' } as const

    it.each([
      [
        'the final view',
        (connection: FakeConnection) =>
          connection.receiveState(
            match({ ...createFixtureView(), phase: 'ended', result }),
          ),
      ],
      [
        'the message',
        (connection: FakeConnection) =>
          connection.receiveMessage({ type: 'match.ended', result }),
      ],
    ])('is final when it arrives with %s', async (_, end) => {
      const connection = await enterMatch()
      end(connection)
      expect(state().status).toEqual({ kind: 'ended', result })
      expect(saved).toBeNull()

      connection.close(1006)
      await vi.advanceTimersByTimeAsync(120_000)
      expect(state().status).toEqual({ kind: 'ended', result })
      expect(gateway.attempts).toHaveLength(1)
    })

    it('leaves the old room for a new one and ignores its late events', async () => {
      const old = await enterMatch()
      old.receiveMessage({ type: 'match.ended', result })
      client.returnToLobby()
      expect(old.hasLeft).toBe(true)
      expect(requests().at(-1)).toEqual({ kind: 'join' })

      const next = await connect('b')
      next.receiveState(lobby(false))
      const before = state()
      old.receiveState(match(createFixtureView()))
      old.receiveMessage({ type: 'match.ended', result })
      old.close(1006)

      expect(state()).toBe(before)
      expect(saved).toEqual(next.session)
      expect(
        client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 }),
      ).toBe('sent')
    })
  })

  describe('commands', () => {
    it('carry the version of the view on screen', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
      connection.receiveState(match(createFixtureView({ viewVersion: 7 })))
      client.send({ type: 'turn.ready' })

      expect(
        connection.sent.map(({ expectedViewVersion, command }) => [
          expectedViewVersion,
          command.type,
        ]),
      ).toEqual([
        [0, 'lobby.ready'],
        [7, 'turn.ready'],
      ])
      const ids = connection.sent.map(({ requestId }) => requestId)
      expect(new Set(ids).size).toBe(2)
    })

    it('change nothing but the pending marker until they are confirmed', async () => {
      const connection = await enterMatch()
      const { view } = state()
      expect(client.send({ type: 'turn.ready' })).toBe('sent')
      expect(state().view).toBe(view)
      expect(state().pending?.command).toEqual({ type: 'turn.ready' })
      expect(client.send({ type: 'turn.ready' })).toBe('busy')
      expect(connection.sent).toHaveLength(1)

      // Only public data changed, so this confirms nothing.
      connection.receiveState(match(createFixtureView({ viewVersion: 12 })))
      expect(state().pending).not.toBeNull()
      connection.receiveState(match(createFixtureView({ viewVersion: 13 })))
      expect(state().pending).toBeNull()
    })

    it('stop being pending when they are rejected', async () => {
      const connection = await enterMatch()
      client.send({ type: 'turn.ready' })
      const reject = (requestId: string) =>
        connection.receiveMessage({
          type: 'command.rejected',
          requestId,
          error: { code: 'STALE_STATE', message: 'Too late', requestId },
        })

      reject('another request')
      expect(state().pending).not.toBeNull()
      reject(connection.sent[0]?.requestId ?? '')
      expect(state().pending).toBeNull()
      expect(state().rejection?.code).toBe('STALE_STATE')
      expect(connection.sent).toHaveLength(1)

      client.dismissRejection()
      expect(state().rejection).toBeNull()
    })

    it('are not sent without an open connection', async () => {
      expect(client.send({ type: 'turn.ready' })).toBe('offline')
      const connection = await enterMatch()

      // The socket is closing, but its close event has not arrived yet.
      connection.isOpen = false
      expect(client.send({ type: 'turn.ready' })).toBe('offline')
      connection.close(1006)
      expect(client.send({ type: 'turn.ready' })).toBe('offline')

      expect(connection.sent).toEqual([])
      expect(state().pending).toBeNull()
    })

    it('stop being pending when the connection is lost', async () => {
      const connection = await enterMatch()
      client.send({ type: 'turn.ready' })
      connection.close(1006)
      expect(state().pending).toBeNull()
    })
  })

  describe('readiness in the lobby', () => {
    it('follows the confirmed command, not the opponent', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
      expect(state().lobbyReady).toBe(false)

      connection.receiveState(lobby(false, false))
      expect(state().pending).not.toBeNull()
      connection.receiveState(lobby(true, false))
      expect(state().pending).toBeNull()
      expect(state().lobbyReady).toBe(true)

      client.send({ type: 'lobby.ready', ready: false, settingsRevision: 0 })
      connection.receiveState(lobby(false, false))
      expect(state().lobbyReady).toBe(false)
    })

    it('stays unchanged after a rejection', async () => {
      const connection = await enterLobby()
      client.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
      const requestId = connection.sent[0]?.requestId ?? ''
      connection.receiveMessage({
        type: 'command.rejected',
        requestId,
        error: { code: 'INVALID_PHASE', message: 'No', requestId },
      })
      expect(state().lobbyReady).toBe(false)
      expect(state().pending).toBeNull()
    })
  })

  it('keeps combat results until the player dismisses them', async () => {
    const connection = await enterMatch()
    const combat = (combatId: string) => ({
      type: 'combat.resolved' as const,
      combatId,
      outcome: 'draw' as const,
      winnerId: null,
      ownLosses: [],
      continuation: 'stopped' as const,
    })
    connection.receiveMessage(combat('one'))
    connection.receiveMessage(combat('two'))
    client.dismissCombat()
    expect(state().combatResults).toEqual([combat('two')])
  })

  it('keeps battle results until the player dismisses them', async () => {
    const connection = await enterMatch()
    const battle = (battleId: string) => ({
      type: 'battle.ended' as const,
      battleId,
      winner: 'attacker' as const,
      reason: 'annihilation' as const,
      ownLosses: [],
      enemyLosses: [{ unitTypeId: 'militia', count: 4 }],
    })
    connection.receiveMessage(battle('one'))
    connection.receiveMessage(battle('two'))
    expect(state().battleResults).toEqual([battle('one'), battle('two')])
    client.dismissBattleResult()
    expect(state().battleResults).toEqual([battle('two')])
    expect(state().status.kind).toBe('match')
  })

  it('shows why a queued attack was dropped until the next command', async () => {
    const connection = await enterMatch()
    connection.receiveMessage({
      type: 'battle.dropped' as const,
      reason: 'notAdjacent' as const,
    })
    expect(state().battleDrop).toBe('notAdjacent')
    expect(state().status.kind).toBe('match')
  })

  it('asks for a route without changing the view or the pending command', async () => {
    const connection = await enterMatch()
    client.send({ type: 'turn.ready' })
    const { view, pending } = state()
    const requestId = client.requestPreview({
      type: 'hero.previewRoute',
      heroId: 'hero-1',
      target: { x: 2, y: 2 },
    })
    expect(requestId).not.toBeNull()
    expect(connection.sent.at(-1)).toEqual({
      requestId,
      expectedViewVersion: view?.viewVersion ?? 0,
      command: {
        type: 'hero.previewRoute',
        heroId: 'hero-1',
        target: { x: 2, y: 2 },
      },
    })
    expect(state()).toMatchObject({ view, pending })
  })

  it('clears an earlier refusal when a new route is asked for', async () => {
    const connection = await enterMatch()
    connection.receiveMessage({
      type: 'command.rejected',
      requestId: 'old-request',
      error: { code: 'INVALID_PATH', message: 'No', requestId: 'old-request' },
    })
    expect(state().rejection?.requestId).toBe('old-request')
    client.requestPreview({
      type: 'hero.previewRoute',
      heroId: 'hero-1',
      target: { x: 2, y: 2 },
    })
    expect(state().rejection).toBeNull()
  })

  it('keeps the answer to a route request for the UI to match', async () => {
    const connection = await enterMatch()
    connection.receiveMessage({
      type: 'route.preview',
      requestId: 'preview-1',
      heroId: 'hero-1',
      target: { x: 2, y: 2 },
      path: [
        { x: 1, y: 1 },
        { x: 2, y: 2 },
      ],
      totalCost: 2,
    })
    expect(state().routePreview).toMatchObject({
      requestId: 'preview-1',
      totalCost: 2,
    })
  })

  it('does not ask for a route outside a match', async () => {
    await enterLobby()
    expect(
      client.requestPreview({
        type: 'hero.previewRoute',
        heroId: 'hero-1',
        target: { x: 2, y: 2 },
      }),
    ).toBeNull()
  })
})
