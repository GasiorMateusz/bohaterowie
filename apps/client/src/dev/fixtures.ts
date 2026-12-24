import type { ClientSynchronizedState, PlayerView } from '@heroes/shared'
import { connectionReplacedCode } from '../network/index.js'
import { GameClient } from '../session/index.js'
import { FakeConnection, FakeGateway } from './fake-gateway.js'
import { createEnemyHero, createFixtureView } from './fixture-view.js'

type Fixture = (gateway: FakeGateway) => Promise<void> | void

const fixtures: Record<string, Fixture> = {
  connecting: () => {},
  offline: (gateway) => gateway.attempts[0]?.settle({ kind: 'unreachable' }),
  full: (gateway) =>
    gateway.attempts[0]?.settle({ kind: 'refused', code: 'MATCH_FULL' }),
  lobby: async (gateway) => {
    const connection = await connect(gateway)
    let ready = false
    const update = () => connection.receiveState(lobbyState(ready))
    connection.onSend = ({ command }) => {
      if (command.type !== 'lobby.ready') return
      ready = command.ready
      setTimeout(update, 300)
    }
    update()
  },
  match: async (gateway) => {
    await showMatch(gateway, createFixtureView())
  },
  siege: async (gateway) => {
    await showMatch(
      gateway,
      createFixtureView({
        firstHeroAt: { x: 14, y: 3 },
        visibleEnemies: [
          {
            playerId: 'player-2',
            heroes: [
              createEnemyHero('hero-3', { x: 17, y: 2 }),
              createEnemyHero('hero-4', { x: 13, y: 6 }),
            ],
          },
        ],
      }),
    )
  },
  walking: async (gateway) => {
    const connection = await showMatch(gateway, createFixtureView())
    let step = 0
    setInterval(() => {
      step += 1
      const offset = Math.abs(3 - (step % 6))
      connection.receiveState(
        matchState(
          createFixtureView({
            viewVersion: 12 + step,
            firstHeroAt: { x: 5 + offset - 3, y: 12 },
          }),
        ),
      )
    }, 250)
  },
  reconnecting: async (gateway) => {
    const connection = await showMatch(gateway, createFixtureView())
    connection.close(1006)
  },
  replaced: async (gateway) => {
    const connection = await showMatch(gateway, createFixtureView())
    connection.close(connectionReplacedCode)
  },
  ended: async (gateway) => {
    await showMatch(gateway, {
      ...createFixtureView(),
      phase: 'ended',
      result: { winnerId: 'player-1', reason: 'town' },
    })
  },
}

export function startFixture(name: string): GameClient {
  const fixture = fixtures[name]
  if (fixture === undefined) {
    throw new Error(
      `Unknown fixture '${name}'. Use: ${Object.keys(fixtures).join(', ')}`,
    )
  }
  const gateway = new FakeGateway()
  const client = new GameClient({
    gateway,
    sessions: { load: () => null, save: () => {}, clear: () => {} },
    reconnectWindowMs: 60_000,
  })
  client.start()
  void fixture(gateway)
  return client
}

async function connect(gateway: FakeGateway): Promise<FakeConnection> {
  const connection = new FakeConnection('fixture')
  gateway.attempts[0]?.settle({ kind: 'connected', connection })
  // The client starts to listen once the settled attempt has reached it.
  await new Promise((resolve) => setTimeout(resolve))
  return connection
}

async function showMatch(
  gateway: FakeGateway,
  view: PlayerView,
): Promise<FakeConnection> {
  const connection = await connect(gateway)
  connection.receiveState(matchState(view))
  return connection
}

function matchState(playerView: PlayerView): ClientSynchronizedState {
  return {
    public: {
      phase: playerView.phase,
      playerCount: 2,
      seats: [
        { seat: 0, connected: true, ready: false },
        { seat: 1, connected: true, ready: false },
      ],
    },
    playerView,
  }
}

function lobbyState(ready: boolean): ClientSynchronizedState {
  return {
    public: {
      phase: 'lobby',
      playerCount: 2,
      seats: [
        { seat: 0, connected: true, ready: true },
        { seat: 1, connected: true, ready },
      ],
    },
  }
}
