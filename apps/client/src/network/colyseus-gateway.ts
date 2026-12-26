import type {
  ClientCommandEnvelope,
  CombatResolvedMessage,
  CommandMessageName,
  BattleDroppedMessage,
  BattleEndedMessage,
  CommandRejectedMessage,
  GameRoomName,
  JoinOptions,
  JoinRefusalCode,
  LocalSession,
  MatchEndedMessage,
  MatchStartFailedMessage,
  RoutePreviewMessage,
  WireRoomState,
} from '@heroes/shared'
import { Client } from '@colyseus/sdk'
import type {
  ConnectionEvents,
  ConnectRequest,
  ConnectResult,
  GameConnection,
  GameGateway,
} from './gateway.js'
import { createWireDecoder } from './wire-decoder.js'

const roomName: GameRoomName = 'game'
const commandMessage: CommandMessageName = 'command'

const attemptTimeoutMs = 5_000
const pingIntervalMs = 3_000
const maxUnansweredPings = 2
/** The SDK reports this close code at once instead of waiting for the peer. */
const droppedCloseCode = 4010

/** Colyseus matchmaking errors, e.g. for a room that no longer exists. */
const matchmakingErrors = { first: 520, last: 526 }

/** The part of the SDK's Room that this adapter uses. */
export interface SdkRoom {
  readonly roomId: string
  readonly sessionId: string
  readonly reconnectionToken: string
  readonly reconnection: { enabled: boolean }
  readonly connection: { readonly isOpen: boolean; close(code?: number): void }
  onStateChange(callback: (state: WireRoomState) => void): unknown
  onLeave(callback: (code: number) => void): unknown
  onMessage<Message>(
    type: string,
    callback: (message: Message) => void,
  ): unknown
  send(type: string, payload: ClientCommandEnvelope): void
  ping(callback: () => void): void
  leave(consented?: boolean): Promise<number>
}

/** The part of the SDK's Client that this adapter uses. */
export interface SdkClient {
  join(roomName: string, options: JoinOptions): Promise<SdkRoom>
  joinById(roomId: string, options: JoinOptions): Promise<SdkRoom>
}

export function createColyseusGateway(origin: string): GameGateway {
  return createGateway((signal) => {
    const client = new Client(origin, {
      fetchFn: (url, init) => fetch(url, { ...init, signal }),
    })
    return {
      join: (name, options) => client.join<WireRoomState>(name, options),
      joinById: (id, options) => client.joinById<WireRoomState>(id, options),
    }
  })
}

export function createGateway(
  createClient: (signal: AbortSignal) => SdkClient,
): GameGateway {
  return {
    async connect(request) {
      const attempt = new AbortController()
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<ConnectResult>((resolve) => {
        timer = setTimeout(() => {
          attempt.abort()
          resolve({ kind: 'unreachable' })
        }, attemptTimeoutMs)
      })
      const answer = openRoom(createClient(attempt.signal), request).then(
        (room) => accept(room, attempt.signal),
        (error: unknown) => classifyFailure(error, request),
      )
      try {
        return await Promise.race([answer, timeout])
      } finally {
        clearTimeout(timer)
      }
    },
  }
}

function openRoom(
  client: SdkClient,
  request: ConnectRequest,
): Promise<SdkRoom> {
  return request.kind === 'join'
    ? client.join(roomName, {})
    : client.joinById(request.session.roomId, {
        resumeToken: request.session.resumeToken,
      })
}

function accept(room: SdkRoom, attempt: AbortSignal): ConnectResult {
  // This client reconnects by itself, with a new room for each attempt.
  room.reconnection.enabled = false
  if (attempt.aborted) {
    // The attempt has timed out, but its late room may hold a seat.
    room.connection.close()
    return { kind: 'unreachable' }
  }
  return { kind: 'connected', connection: new ColyseusConnection(room) }
}

function classifyFailure(
  error: unknown,
  request: ConnectRequest,
): ConnectResult {
  if (error instanceof Error) {
    if (isRefusalCode(error.message)) {
      return { kind: 'refused', code: error.message }
    }
    if (
      request.kind === 'resume' &&
      'code' in error &&
      typeof error.code === 'number' &&
      error.code >= matchmakingErrors.first &&
      error.code <= matchmakingErrors.last
    ) {
      return { kind: 'refused', code: 'MATCH_NOT_FOUND' }
    }
  }
  console.warn('Could not connect to the game server', error)
  return { kind: 'unreachable' }
}

const refusalCodes: Record<JoinRefusalCode, true> = {
  MATCH_FULL: true,
  PLAYER_NOT_FOUND: true,
  MATCH_NOT_FOUND: true,
}

function isRefusalCode(message: string): message is JoinRefusalCode {
  return Object.hasOwn(refusalCodes, message)
}

class ColyseusConnection implements GameConnection {
  readonly session: LocalSession
  readonly #room: SdkRoom
  #unansweredPings = 0

  constructor(room: SdkRoom) {
    this.#room = room
    this.session = {
      sessionId: room.sessionId,
      roomId: room.roomId,
      resumeToken: readResumeToken(room),
    }
  }

  get isOpen(): boolean {
    return this.#room.connection.isOpen
  }

  listen(events: ConnectionEvents): void {
    const room = this.#room
    const decode = createWireDecoder()
    room.onStateChange((state) => events.onState(decode(state)))
    room.onMessage<CommandRejectedMessage>('command.rejected', (message) =>
      events.onMessage(message),
    )
    room.onMessage<CombatResolvedMessage>('combat.resolved', (message) =>
      events.onMessage(message),
    )
    room.onMessage<MatchEndedMessage>('match.ended', (message) =>
      events.onMessage(message),
    )
    room.onMessage<MatchStartFailedMessage>('match.startFailed', (message) =>
      events.onMessage(message),
    )
    room.onMessage<RoutePreviewMessage>('route.preview', (message) =>
      events.onMessage(message),
    )
    room.onMessage<BattleEndedMessage>('battle.ended', (message) =>
      events.onMessage(message),
    )
    room.onMessage<BattleDroppedMessage>('battle.dropped', (message) =>
      events.onMessage(message),
    )
    const pingTimer = setInterval(() => this.checkHealth(), pingIntervalMs)
    room.onLeave((code) => {
      clearInterval(pingTimer)
      events.onClose(code)
    })
  }

  send(envelope: ClientCommandEnvelope): void {
    // The SDK would queue the message and deliver it after a reconnection.
    if (!this.isOpen) throw new Error('The connection is not open')
    this.#room.send(commandMessage, envelope)
  }

  /**
   * After a phone sleeps or changes networks, a dead socket can look open for
   * minutes, while the server is already counting down the reconnect window.
   */
  checkHealth(): void {
    if (this.#unansweredPings >= maxUnansweredPings) {
      this.#room.connection.close(droppedCloseCode)
      return
    }
    this.#unansweredPings += 1
    this.#room.ping(() => {
      this.#unansweredPings = 0
    })
  }

  leave(): void {
    void this.#room.leave()
  }
}

/** The SDK exposes the token of the join handshake as "{roomId}:{token}". */
function readResumeToken(room: SdkRoom): string {
  const prefix = `${room.roomId}:`
  const token = room.reconnectionToken.slice(prefix.length)
  if (!room.reconnectionToken.startsWith(prefix) || token === '') {
    throw new Error('The join handshake contained no resume token')
  }
  return token
}
