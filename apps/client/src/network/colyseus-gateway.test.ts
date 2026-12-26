import type {
  ClientCommandEnvelope,
  JoinOptions,
  WireRoomState,
} from '@heroes/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createGateway,
  type SdkClient,
  type SdkRoom,
} from './colyseus-gateway.js'
import type { ConnectResult, GameConnection } from './gateway.js'

const session = { sessionId: 's', roomId: 'old', resumeToken: 'secret' }

class FakeRoom implements SdkRoom {
  roomId = 'room-1'
  sessionId = 'session-1'
  reconnectionToken = 'room-1:token-1'
  reconnection = { enabled: true }
  closedWith: (number | undefined)[] = []
  sent: [string, ClientCommandEnvelope][] = []
  pongs: (() => void)[] = []
  leaveHandlers: ((code: number) => void)[] = []
  stateHandlers: ((state: WireRoomState) => void)[] = []
  readonly connection = {
    isOpen: true,
    close: (code?: number) => void this.closedWith.push(code),
  }

  onStateChange(callback: (state: WireRoomState) => void): void {
    this.stateHandlers.push(callback)
  }
  onLeave(callback: (code: number) => void): void {
    this.leaveHandlers.push(callback)
  }
  handlers = new Map<string, (message: unknown) => void>()
  onMessage<Message>(type: string, callback: (message: Message) => void): void {
    this.handlers.set(type, callback as (message: unknown) => void)
  }
  send(type: string, payload: ClientCommandEnvelope): void {
    this.sent.push([type, payload])
  }
  ping(callback: () => void): void {
    this.pongs.push(callback)
  }
  leave(): Promise<number> {
    return Promise.resolve(4000)
  }
}

function gatewayWith(answer: () => Promise<SdkRoom>) {
  const calls: [string, string, JoinOptions][] = []
  const client: SdkClient = {
    join: (name, options) => {
      calls.push(['join', name, options])
      return answer()
    },
    joinById: (id, options) => {
      calls.push(['joinById', id, options])
      return answer()
    },
  }
  return { gateway: createGateway(() => client), calls }
}

function connectionOf(result: ConnectResult): GameConnection {
  if (result.kind !== 'connected') throw new Error(result.kind)
  return result.connection
}

function sdkError(message: string, code: unknown): Error {
  return Object.assign(new Error(message), { code })
}

describe('Colyseus gateway', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('joins the game room and takes the resume token from the handshake', async () => {
    const room = new FakeRoom()
    const { gateway, calls } = gatewayWith(() => Promise.resolve(room))

    const connection = connectionOf(await gateway.connect({ kind: 'join' }))

    expect(calls).toEqual([['join', 'game', {}]])
    expect(connection.session).toEqual({
      sessionId: 'session-1',
      roomId: 'room-1',
      resumeToken: 'token-1',
    })
    expect(room.reconnection.enabled).toBe(false)
  })

  it('resumes the stored room with the stored token', async () => {
    const { gateway, calls } = gatewayWith(() =>
      Promise.resolve(new FakeRoom()),
    )
    await gateway.connect({ kind: 'resume', session })
    expect(calls).toEqual([['joinById', 'old', { resumeToken: 'secret' }]])
  })

  it.each([
    ['MATCH_FULL', 525],
    ['PLAYER_NOT_FOUND', 525],
    ['MATCH_NOT_FOUND', undefined],
  ])('recognizes the refusal %s', async (message, code) => {
    const { gateway } = gatewayWith(() =>
      Promise.reject(sdkError(message, code)),
    )
    expect(await gateway.connect({ kind: 'resume', session })).toEqual({
      kind: 'refused',
      code: message,
    })
  })

  it('treats a room that is gone as refused when resuming', async () => {
    const { gateway } = gatewayWith(() =>
      Promise.reject(sdkError('room "old" not found', 522)),
    )
    expect(await gateway.connect({ kind: 'resume', session })).toEqual({
      kind: 'refused',
      code: 'MATCH_NOT_FOUND',
    })
    // A new player would find no room only while the server prepares one.
    expect(await gateway.connect({ kind: 'join' })).toEqual({
      kind: 'unreachable',
    })
  })

  it.each([
    ['a failed fetch', sdkError('Failed to fetch', undefined)],
    ['a proxy without a server', sdkError('Internal Server Error', 500)],
    ['a broken WebSocket', sdkError('', 1006)],
  ])('does not take %s for a refusal', async (_, error) => {
    const { gateway } = gatewayWith(() => Promise.reject(error))
    expect(await gateway.connect({ kind: 'resume', session })).toEqual({
      kind: 'unreachable',
    })
  })

  it('gives up on a silent server and closes a room that arrives late', async () => {
    const room = new FakeRoom()
    let arrive: (room: SdkRoom) => void = () => {}
    const { gateway } = gatewayWith(
      () => new Promise((resolve) => (arrive = resolve)),
    )
    const result = gateway.connect({ kind: 'join' })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await result).toEqual({ kind: 'unreachable' })

    arrive(room)
    await vi.advanceTimersByTimeAsync(0)
    expect(room.reconnection.enabled).toBe(false)
    expect(room.closedWith).toHaveLength(1)
  })

  it('never hands a message to a closed connection', async () => {
    const room = new FakeRoom()
    const { gateway } = gatewayWith(() => Promise.resolve(room))
    const connection = connectionOf(await gateway.connect({ kind: 'join' }))
    const envelope: ClientCommandEnvelope = {
      requestId: 'request-1',
      expectedViewVersion: 0,
      command: { type: 'lobby.ready', ready: true, settingsRevision: 0 },
    }

    connection.send(envelope)
    room.connection.isOpen = false
    expect(() => connection.send(envelope)).toThrow('not open')
    expect(room.sent).toEqual([['command', envelope]])
  })

  it('forwards battle results and dropped attacks to the listener', async () => {
    const room = new FakeRoom()
    const { gateway } = gatewayWith(() => Promise.resolve(room))
    const connection = connectionOf(await gateway.connect({ kind: 'join' }))
    const onMessage = vi.fn()
    connection.listen({ onState: () => {}, onMessage, onClose: () => {} })

    const dropped = {
      type: 'battle.dropped' as const,
      reason: 'notAdjacent' as const,
    }
    room.handlers.get('battle.dropped')?.(dropped)
    expect(onMessage).toHaveBeenCalledWith(dropped)
    expect(room.handlers.has('battle.ended')).toBe(true)
  })

  it('forwards the answers to route previews to the listener', async () => {
    const room = new FakeRoom()
    const { gateway } = gatewayWith(() => Promise.resolve(room))
    const connection = connectionOf(await gateway.connect({ kind: 'join' }))
    const onMessage = vi.fn()
    connection.listen({ onState: () => {}, onMessage, onClose: () => {} })

    const preview = {
      type: 'route.preview' as const,
      requestId: 'preview-1',
      heroId: 'hero-1',
      target: { x: 2, y: 2 },
      path: [{ x: 2, y: 2 }],
      totalCost: 1,
    }
    room.handlers.get('route.preview')?.(preview)
    expect(onMessage).toHaveBeenCalledWith(preview)
  })

  it('closes a connection that stopped answering, but not a healthy one', async () => {
    const room = new FakeRoom()
    const { gateway } = gatewayWith(() => Promise.resolve(room))
    const connection = connectionOf(await gateway.connect({ kind: 'join' }))
    const onClose = vi.fn()
    connection.listen({ onState: () => {}, onMessage: () => {}, onClose })

    for (let tick = 0; tick < 5; tick += 1) {
      await vi.advanceTimersByTimeAsync(3_000)
      room.pongs.at(-1)?.()
    }
    expect(room.closedWith).toEqual([])

    await vi.advanceTimersByTimeAsync(9_000)
    expect(room.closedWith).toEqual([4010])

    room.leaveHandlers.forEach((handler) => handler(4010))
    const pings = room.pongs.length
    await vi.advanceTimersByTimeAsync(9_000)
    expect(onClose).toHaveBeenCalledExactlyOnceWith(4010)
    expect(room.pongs).toHaveLength(pings)
  })
})
