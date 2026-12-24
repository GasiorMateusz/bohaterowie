import { matchMaker, Server } from 'colyseus'
import type { Application } from 'express'
import { gameRoomName, SessionRoom } from './session-room.js'

export interface GameServerOptions {
  host: string
  /** 0 picks a free port. */
  port: number
  configureHttp?: (app: Application) => void
  /** Shut down on process signals; tests stop the server themselves. */
  handleSignals: boolean
}

export interface GameServer {
  port: number
  stop(): Promise<void>
}

export async function startGameServer(
  options: GameServerOptions,
): Promise<GameServer> {
  // Clients may only join the room that the server created. By default they
  // could also create rooms of their own.
  matchMaker.controller.exposedMethods = ['join', 'joinById']

  const { configureHttp } = options
  const server = new Server({
    greet: false,
    gracefullyShutdown: options.handleSignals,
    express: (app) => configureHttp?.(app),
  })
  server.define(gameRoomName, SessionRoom)
  await server.listen(options.port, options.host)
  await matchMaker.createRoom(gameRoomName, {})

  const address = server.transport.server?.address()
  if (address === null || typeof address !== 'object') {
    throw new Error('The game server has no TCP address')
  }

  return {
    port: address.port,
    stop: () => server.gracefullyShutdown(false),
  }
}
