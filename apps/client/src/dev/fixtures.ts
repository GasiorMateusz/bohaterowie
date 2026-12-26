import type {
  ClientCommandEnvelope,
  ClientSynchronizedState,
  CombatResolvedMessage,
  Coord,
  MatchSettings,
  PlayerView,
} from '@heroes/shared'
import { displayMatchSettings } from '../app/display-balance.js'
import { connectionReplacedCode } from '../network/index.js'
import { GameClient } from '../session/index.js'
import { FakeConnection, FakeGateway } from './fake-gateway.js'
import {
  createEnemyHero,
  createFixtureBattle,
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from './fixture-view.js'

declare global {
  interface Window {
    /** Commands that the fixture received, for automated checks. */
    fixtureCommands?: ClientCommandEnvelope[]
  }
}

type Fixture = (gateway: FakeGateway) => Promise<void> | void

const inTown = fixtureTownPosition
const beforeTown: Coord = { x: 3, y: 16 }

const fixtures: Record<string, Fixture> = {
  connecting: () => {},
  offline: (gateway) => gateway.attempts[0]?.settle({ kind: 'unreachable' }),
  full: (gateway) =>
    gateway.attempts[0]?.settle({ kind: 'refused', code: 'MATCH_FULL' }),
  lobby: async (gateway) => {
    const connection = await connect(gateway)
    let ready = false
    let settings = displayMatchSettings.defaults
    let revision = 0
    const update = () =>
      connection.receiveState(lobbyState(ready, settings, revision))
    connection.onSend = ({ command }) => {
      if (command.type === 'lobby.ready') ready = command.ready
      else if (command.type === 'lobby.configure') {
        const { startingResources, dailyIncome } = command.changes
        settings = {
          ...settings,
          ...command.changes,
          startingResources: {
            ...settings.startingResources,
            ...startingResources,
          },
          dailyIncome: { ...settings.dailyIncome, ...dailyIncome },
        }
        revision += 1
        ready = false
      } else if (command.type === 'lobby.resetSettings') {
        settings = displayMatchSettings.defaults
        revision += 1
        ready = false
      } else return
      setTimeout(update, 300)
    }
    update()
  },
  match: async (gateway) => {
    await playMatch(gateway, createFixtureView())
  },
  siege: async (gateway) => {
    await playMatch(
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
  /** Both heroes can exchange, and one of them also with the garrison. */
  exchange: async (gateway) => {
    await playMatch(
      gateway,
      createFixtureView({
        ownPlayer: {
          heroes: [
            createHero('hero-1', beforeTown, 5, ['item-2', 'item-3']),
            {
              ...createHero('hero-2', inTown, 8, ['item-4', 'item-5']),
              equipment: { helmet: 'item-1' },
            },
          ],
          artifacts: {
            'item-1': 'horned-helm',
            'item-2': 'leather-cap',
            'item-3': 'battle-axe',
            'item-4': 'crown-of-command',
            'item-5': 'winged-boots',
          },
        },
      }),
    )
  },
  /** The second hero is defeated and the town tile is free. */
  defeated: async (gateway) => {
    await playMatch(
      gateway,
      createFixtureView({
        ownPlayer: {
          heroes: [
            createHero('hero-1', beforeTown, 0),
            {
              ...createHero('hero-2', inTown, 0),
              status: 'defeated',
              position: null,
              army: { stacks: [] },
            },
          ],
        },
      }),
    )
  },
  /** Heroes stand still; the version alone changes four times a second. */
  busy: async (gateway) => {
    const match = await playMatch(gateway, createFixtureView())
    setInterval(() => match.show(match.view), 250)
  },
  rejected: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.receiveMessage({
      type: 'command.rejected',
      requestId: 'request-1',
      error: {
        code: 'INSUFFICIENT_RESOURCES',
        message: 'You do not have enough resources.',
        requestId: 'request-1',
      },
    })
  },
  combat: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.receiveMessage(combat('win', 'player-1'))
    connection.receiveMessage(combat('loss', null))
  },
  'last-combat': async (gateway) => {
    const match = await playMatch(gateway, createFixtureView())
    match.show({
      ...match.view,
      phase: 'ended',
      result: { winnerId: 'player-2', reason: 'town' },
    })
    match.connection.receiveMessage(combat('loss', 'player-2'))
  },
  reconnecting: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.close(1006)
  },
  /** The connection breaks five seconds after the start. */
  dropping: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    setTimeout(() => connection.close(1006), 5_000)
  },
  lost: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.close(1006)
    setTimeout(
      () =>
        gateway.attempts[1]?.settle({
          kind: 'refused',
          code: 'MATCH_NOT_FOUND',
        }),
      1_200,
    )
  },
  replaced: async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.close(connectionReplacedCode)
  },
  /** A battle is shown; two stacks may act and one has the Defend marker. */
  battle: async (gateway) => {
    await playMatch(gateway, {
      ...createFixtureView(),
      battle: createFixtureBattle(),
    })
  },
  /** The world map with the result of a battle that has just ended. */
  'battle-result': async (gateway) => {
    const { connection } = await playMatch(gateway, createFixtureView())
    connection.receiveMessage({
      type: 'battle.ended',
      battleId: 'fixture-battle',
      winner: 'attacker',
      reason: 'annihilation',
      ownLosses: [{ unitTypeId: 'militia', count: 3 }],
      enemyLosses: [
        { unitTypeId: 'archer', count: 4 },
        { unitTypeId: 'militia', count: 9 },
      ],
    })
  },
  ended: async (gateway) => {
    await playMatch(gateway, {
      ...createFixtureView({ turn: 15 }),
      phase: 'ended',
      result: {
        winnerId: 'player-1',
        reason: 'turn_limit',
        scoreByPlayer: { 'player-1': 74, 'player-2': 58 },
      },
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
  window.fixtureCommands = connection.sent
  gateway.attempts[0]?.settle({ kind: 'connected', connection })
  // The client starts to listen once the settled attempt has reached it.
  await new Promise((resolve) => setTimeout(resolve))
  return connection
}

interface FixtureMatch {
  connection: FakeConnection
  view: PlayerView
  show(view: PlayerView): void
}

/**
 * Answers `hero.move` by walking and `turn.ready` by waiting; other commands
 * are rejected. This only feeds the UI and does not repeat the game rules.
 */
async function playMatch(
  gateway: FakeGateway,
  start: PlayerView,
): Promise<FixtureMatch> {
  const connection = await connect(gateway)
  const match: FixtureMatch = {
    connection,
    view: start,
    show(view) {
      match.view = { ...view, viewVersion: match.view.viewVersion + 1 }
      connection.receiveState(matchState(match.view))
    },
  }
  connection.onSend = ({ command, requestId }) => {
    switch (command.type) {
      case 'hero.move':
        walk(match, command.heroId, command.path)
        return
      case 'turn.ready':
        setTimeout(() => showOwn(match, { ready: true }), 50)
        return
      default:
        setTimeout(() => {
          connection.receiveMessage({
            type: 'command.rejected',
            requestId,
            error: {
              code: 'ILLEGAL_ACTION',
              message: 'The fixture does not support this action.',
              requestId,
            },
          })
        }, 50)
    }
  }
  match.show(start)
  return match
}

function walk(match: FixtureMatch, heroId: string, path: Coord[]): void {
  const update = (position: Coord | null, rest: Coord[], cost: number) => {
    const heroes = match.view.ownPlayer.heroes.map((hero) =>
      hero.id === heroId
        ? {
            ...hero,
            position: position ?? hero.position,
            movementRemaining: hero.movementRemaining - cost,
            activePath: rest.length === 0 ? null : rest,
          }
        : hero,
    )
    const { ownPlayer } = match.view
    match.show(
      createFixtureView({
        ownPlayer: { ...ownPlayer, heroes },
        visibleEnemies: match.view.visibleEnemies,
      }),
    )
  }
  const movement =
    match.view.ownPlayer.heroes.find(({ id }) => id === heroId)
      ?.movementRemaining ?? 0
  setTimeout(() => update(null, path, 0), 50)
  path.slice(0, movement).forEach((step, index) => {
    const isLast = index + 1 === movement
    setTimeout(
      () => update(step, isLast ? [] : path.slice(index + 1), 1),
      300 + index * 250,
    )
  })
}

function showOwn(
  match: FixtureMatch,
  change: Partial<PlayerView['ownPlayer']>,
): void {
  const ownPlayer = { ...match.view.ownPlayer, ...change }
  match.show({ ...match.view, ownPlayer })
}

function combat(
  outcome: CombatResolvedMessage['outcome'],
  winnerId: string | null,
): CombatResolvedMessage {
  return {
    type: 'combat.resolved',
    combatId: `combat-${outcome}`,
    outcome,
    winnerId,
    ownLosses: [
      { unitTypeId: 'militia', count: outcome === 'win' ? 4 : 10 },
      { unitTypeId: 'archer', count: outcome === 'win' ? 1 : 3 },
    ],
    ...(outcome === 'win'
      ? { enemyLosses: [{ unitTypeId: 'militia', count: 10 }] }
      : {}),
    ownExperience: outcome === 'win' ? 180 : 0,
    continuation: 'stopped',
  }
}

function matchState(playerView: PlayerView): ClientSynchronizedState {
  return {
    public: {
      phase: playerView.phase,
      playerCount: 2,
      seats: [
        { seat: 0, connected: true, ready: playerView.ownPlayer.ready },
        { seat: 1, connected: true, ready: false },
      ],
      settings: displayMatchSettings.defaults,
      settingsRevision: 0,
    },
    playerView,
  }
}

function lobbyState(
  ready: boolean,
  settings: MatchSettings,
  settingsRevision: number,
): ClientSynchronizedState {
  return {
    public: {
      phase: 'lobby',
      playerCount: 2,
      seats: [
        // The other player agrees to whatever the settings are, until a change.
        { seat: 0, connected: true, ready: settingsRevision === 0 },
        { seat: 1, connected: true, ready },
      ],
      settings,
      settingsRevision,
    },
  }
}
