import type { GameRoomName } from '@heroes/shared'

const roomName: GameRoomName = 'game'

/** Reserves a connection and closes it before the join handshake is over. */
export async function vanishDuringJoin(port: number): Promise<void> {
  const response = await fetch(
    `http://127.0.0.1:${port}/matchmake/join/${roomName}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    },
  )
  const { processId, roomId, sessionId } = await response.json()
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/${processId}/${roomId}?sessionId=${sessionId}`,
  )
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => {
      socket.close()
      resolve()
    })
    socket.addEventListener('error', () => {
      reject(new Error('The device could not connect'))
    })
  })
}
