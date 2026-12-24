import { connect, createServer, type Socket } from 'node:net'

export interface FreezingProxy {
  port: number
  /** Holds all traffic back without closing anything, like a lost Wi-Fi. */
  freeze(): void
  /** Delivers what was held back. */
  unfreeze(): void
  stop(): void
}

export async function startFreezingProxy(
  serverPort: number,
): Promise<FreezingProxy> {
  const sockets = new Set<Socket>()
  const proxy = createServer((client) => {
    const server = connect(serverPort, '127.0.0.1')
    const directions = [
      [client, server],
      [server, client],
    ] as const
    for (const [from, to] of directions) {
      sockets.add(from)
      from.on('data', (data) => to.write(data))
      from.on('end', () => to.end())
      from.on('error', () => to.destroy())
      from.on('close', () => sockets.delete(from))
    }
  })
  await new Promise<void>((resolve) => {
    proxy.listen(0, '127.0.0.1', resolve)
  })
  const address = proxy.address()
  if (address === null || typeof address === 'string') {
    throw new Error('The proxy has no TCP address')
  }

  return {
    port: address.port,
    freeze: () => sockets.forEach((socket) => socket.pause()),
    unfreeze: () => sockets.forEach((socket) => socket.resume()),
    stop() {
      sockets.forEach((socket) => socket.destroy())
      proxy.close()
    },
  }
}
