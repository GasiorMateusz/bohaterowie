import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { matchMaker, Server } from 'colyseus'
import type { Application } from 'express'
import {
  createMatchEngine,
  createSettingsStore,
  type GameSessionOptions,
} from '../../application/game/index.js'
import { defaultBalance, type BalanceConfig } from '../../config/balance.js'
import { defaultMatchSettings } from '../../config/match-settings.js'
import { systemClock } from '../../kernel/index.js'
import { consoleLog } from '../console-log.js'
import {
  gameRoomName,
  SessionRoom,
  type SessionRoomContext,
} from './session-room.js'

export interface GameServerOptions {
  host: string
  /** 0 picks a free port. */
  port: number
  configureHttp?: (app: Application) => void
  /** Shut down on process signals; tests stop the server themselves. */
  handleSignals: boolean
  /** Must be valid already. The approved values by default. */
  balance?: BalanceConfig
  /** Replaces parts of the production setup, such as the clock, in tests. */
  overrides?: Partial<Omit<GameSessionOptions, 'balance'>>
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

  const context: SessionRoomContext = {
    session: createSessionOptions(options),
    pollIntervalMs: 25,
    openLobby: async () => {
      await matchMaker.createRoom(gameRoomName, {})
    },
  }
  class GameRoom extends SessionRoom {
    protected override readonly context = context
  }

  const { configureHttp } = options
  const server = new Server({
    greet: false,
    gracefullyShutdown: options.handleSignals,
    express: (app) => configureHttp?.(app),
  })
  server.define(gameRoomName, GameRoom)
  await server.listen(options.port, options.host)
  await context.openLobby()

  const address = server.transport.server?.address()
  if (address === null || typeof address !== 'object') {
    throw new Error('The game server has no TCP address')
  }

  return {
    port: address.port,
    stop: () => server.gracefullyShutdown(false),
  }
}

function createSessionOptions({
  balance = defaultBalance,
  overrides,
}: GameServerOptions): GameSessionOptions {
  return {
    balance,
    clock: systemClock,
    createEngine: (matchBalance) =>
      createMatchEngine({
        balance: matchBalance,
        createId: randomUUID,
        createSeed: () => randomInt(2 ** 32),
      }),
    log: consoleLog,
    settings: createSettingsStore(defaultMatchSettings(balance)),
    createPlayerId: randomUUID,
    createResumeToken: () => randomBytes(24).toString('base64url'),
    ...overrides,
  }
}
