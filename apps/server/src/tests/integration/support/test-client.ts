import type {
  ClientCommand,
  CommandRejectedMessage,
  GameErrorCode,
  OwnPlayerView,
  ServerMessage,
  WirePlayerView,
  WireRoomState,
} from '@heroes/shared'
import { Client, type Room } from '@colyseus/sdk'
import { eventually } from './eventually.js'

/** Colyseus frame codes that carry room state. */
const stateFrameCodes = new Set([14, 15])

const messageTypes: ServerMessage['type'][] = [
  'command.rejected',
  'battle.ended',
  'battle.dropped',
  'combat.resolved',
  'match.ended',
  'match.startFailed',
  'route.preview',
]

export type JoinMethod = 'join' | 'joinOrCreate' | 'create' | 'joinById'

export interface JoinRequest {
  method?: JoinMethod
  /** Required by `joinById`. */
  roomId?: string
  /** Deliberately untyped: tests also send malformed options. */
  options?: Record<string, unknown>
}

export class TestClient {
  /** Every binary frame received after joining, exactly as sent. */
  readonly frames: Buffer[] = []
  readonly messages: ServerMessage[] = []
  stateChanges = 0
  /** Set once the connection has closed. */
  closeCode: number | undefined
  /** Kept here because the SDK room may change it. */
  readonly resumeToken: string
  private requests = 0

  constructor(
    readonly room: Room<unknown, WireRoomState>,
    socket: MessageSocket,
  ) {
    room.reconnection.enabled = false
    this.resumeToken = room.reconnectionToken.slice(room.roomId.length + 1)
    socket.addEventListener('message', ({ data }) => {
      this.frames.push(toBuffer(data))
    })
    room.onStateChange(() => {
      this.stateChanges += 1
    })
    room.onLeave((code) => {
      this.closeCode = code
    })
    for (const type of messageTypes) {
      room.onMessage(type, (message: ServerMessage) => {
        this.messages.push(message)
      })
    }
  }

  /** Frames that carry state; a pong or a message is not one of them. */
  stateFrames(): Buffer[] {
    return this.frames.filter((frame) => stateFrameCodes.has(frame[0] ?? -1))
  }

  /** True when any received byte sequence spells the text. */
  hasReceived(text: string): boolean {
    return this.frames.some((frame) => frame.includes(text))
  }

  /** The filled private slot; undefined before a match starts. */
  get view(): WirePlayerView | undefined {
    const { playerView0, playerView1 } = this.room.state
    const filled = [playerView0, playerView1].filter(
      (slot) => slot?.matchId !== undefined,
    )
    if (filled.length > 1) throw new Error('Received the views of both players')
    return filled[0]
  }

  get ownPlayer(): OwnPlayerView {
    return JSON.parse(this.view?.ownPlayer ?? 'null')
  }

  /** Returns the request id. */
  send(
    command: ClientCommand,
    requestId = `${this.room.sessionId}-${++this.requests}`,
  ): string {
    this.room.send('command', {
      requestId,
      expectedViewVersion: this.view?.viewVersion ?? 0,
      command,
    })
    return requestId
  }

  rejections(requestId: string): GameErrorCode[] {
    return this.messages
      .filter(
        (message): message is CommandRejectedMessage =>
          message.type === 'command.rejected' &&
          message.requestId === requestId,
      )
      .map(({ error }) => error.code)
  }

  /** `consented: false` closes the socket as a lost page would. */
  async leave(consented = true): Promise<void> {
    await this.room.leave(consented)
  }
}

/** Resolves when the first state has arrived. */
export async function joinGame(
  port: number,
  { method = 'join', roomId = 'game', options = {} }: JoinRequest = {},
): Promise<TestClient> {
  const sdk = new Client(`http://127.0.0.1:${port}`)
  const room = await sdk[method]<WireRoomState>(
    method === 'joinById' ? roomId : 'game',
    options,
  )
  const client = new TestClient(room, readSocket(room))
  await eventually('the first state arrives', () => client.stateChanges > 0)
  return client
}

/** Joins two clients and gets both ready; resolves when the match is visible. */
export async function startMatch(
  port: number,
  request?: JoinRequest,
): Promise<[TestClient, TestClient]> {
  const first = await joinGame(port, request)
  const second = await joinGame(port, request)
  const { settingsRevision } = second.room.state
  first.send({ type: 'lobby.ready', ready: true, settingsRevision })
  second.send({ type: 'lobby.ready', ready: true, settingsRevision })
  await eventually(
    'both clients see the match',
    () => first.view !== undefined && second.view !== undefined,
  )
  return [first, second]
}

/** The message of a refused join; `JOINED` when it was not refused. */
export function refusalOf(attempt: Promise<TestClient>): Promise<string> {
  return attempt.then(
    () => 'JOINED',
    (error: unknown) => (error instanceof Error ? error.message : 'UNKNOWN'),
  )
}

interface MessageSocket {
  addEventListener(
    type: 'message',
    listener: (event: { data: unknown }) => void,
  ): void
}

/** The SDK does not type its socket, so its shape is checked at run time. */
function readSocket(room: Room<unknown, WireRoomState>): MessageSocket {
  const { transport } = room.connection
  const socket: unknown = 'ws' in transport ? transport.ws : undefined
  if (
    typeof socket !== 'object' ||
    socket === null ||
    !('addEventListener' in socket) ||
    typeof socket.addEventListener !== 'function'
  ) {
    throw new TypeError('The SDK connection exposes no WebSocket')
  }
  return socket as MessageSocket
}

function toBuffer(data: unknown): Buffer {
  if (data instanceof ArrayBuffer) return Buffer.from(data.slice(0))
  if (data instanceof Uint8Array) return Buffer.from(data)
  throw new TypeError('Unexpected WebSocket frame type')
}
