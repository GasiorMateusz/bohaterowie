import type { WireRoomState } from '@heroes/shared'
import { Client, type Room } from '@colyseus/sdk'

/** Colyseus frame codes that carry room state. */
const stateFrameCodes = new Set([14, 15])

export interface TestClient {
  room: Room<unknown, WireRoomState>
  /** Every binary frame received after joining, exactly as sent. */
  frames: Uint8Array[]
  /** Frames that carry state; a pong or a message is not one of them. */
  stateFrames(): Uint8Array[]
  leave(): Promise<void>
}

export async function joinGame(
  port: number,
  options: { resumeToken?: string; roomId?: string } = {},
): Promise<TestClient> {
  const sdk = new Client(`http://127.0.0.1:${port}`)
  const joinOptions =
    options.resumeToken === undefined
      ? {}
      : { resumeToken: options.resumeToken }
  const room =
    options.roomId === undefined
      ? await sdk.join<WireRoomState>('game', joinOptions)
      : await sdk.joinById<WireRoomState>(options.roomId, joinOptions)
  room.reconnection.enabled = false

  const frames: Uint8Array[] = []
  const socket = readSocket(room)
  socket.addEventListener('message', (event) => {
    if (event.data instanceof ArrayBuffer) {
      frames.push(new Uint8Array(event.data))
    } else if (event.data instanceof Uint8Array) {
      frames.push(Uint8Array.from(event.data))
    } else {
      throw new TypeError('Unexpected WebSocket frame type')
    }
  })

  return {
    room,
    frames,
    stateFrames: () =>
      frames.filter((frame) => stateFrameCodes.has(frame[0] ?? -1)),
    leave: async () => {
      await room.leave()
    },
  }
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
