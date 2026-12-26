import type {
  ClientCommand,
  MatchSettingChanges,
  TileView,
} from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { defaultMatchSettings } from '../../config/match-settings.js'
import { createArmy } from '../../modules/heroes/index.js'
import { ManualClock } from '../../kernel/index.js'
import {
  deepFreeze,
  drawMatch,
  path,
  withMilitia,
} from '../../tests/support/match-fixture.js'
import { createRecordingLog } from '../../tests/support/recording-log.js'
import type { GameState } from '../match/index.js'
import { createMatchEngine, createSettingsStore, GameSession } from './index.js'

const { reconnectWindowMs, stepIntervalMs, turnLimit } = defaultBalance

/** A running match of the players `a` and `b`, each on its own connection. */
function play(start: GameState) {
  const clock = new ManualClock()
  let players = 0
  let requests = 0
  const game = new GameSession({
    balance: defaultBalance,
    clock,
    createEngine: (balance) => ({
      ...createMatchEngine({
        balance,
        createId: () => 'created-id',
        createSeed: () => 1,
      }),
      start: () => start,
    }),
    settings: createSettingsStore(defaultMatchSettings(defaultBalance)),
    log: createRecordingLog(),
    createPlayerId: () => (players++ === 0 ? 'a' : 'b'),
    createResumeToken: () => `token-${players}`,
  })
  const send = (
    connectionId: 'a' | 'b',
    command: ClientCommand,
    requestId = `request-${++requests}`,
  ) =>
    game.receive(connectionId, {
      requestId,
      expectedViewVersion:
        game.viewOf(connectionId === 'a' ? 0 : 1)?.viewVersion ?? 0,
      command,
    })
  for (const id of ['a', 'b'] as const) game.admit(id, {})
  for (const id of ['a', 'b'] as const) {
    send(id, { type: 'lobby.ready', ready: true, settingsRevision: 0 })
  }
  return { clock, game, send }
}

const field = drawMatch({
  map: ['A.......', ...Array<string>(6).fill('........'), '.......B'],
  heroes: { a1: [6, 6], b1: [1, 6] },
})
// No garrison, so that the capture is no battle and ends the match at once.
const beforeCapture = withEmptyGarrison(withMilitia(field, { a1: 50 }))

function withEmptyGarrison(state: GameState): GameState {
  const towns = Object.fromEntries(
    Object.entries(state.towns).map(([id, town]) => [
      id,
      { ...town, garrison: createArmy({}) },
    ]),
  )
  return deepFreeze({ ...state, towns })
}
const capture: ClientCommand = {
  type: 'hero.move',
  heroId: 'a1',
  path: path([7, 7]),
}

it('recruits only once for a repeated request', () => {
  const { game, send } = play(field)
  const recruit: ClientCommand = {
    type: 'town.recruit',
    townId: 'town-a',
    unitTypeId: 'militia',
    count: 2,
  }
  expect(send('a', recruit, 'recruit')).toEqual([])
  expect(send('a', recruit, 'recruit')).toEqual([])
  expect(JSON.parse(game.viewOf(0)?.ownPlayer ?? '')).toMatchObject({
    resources: { gold: 16 },
    town: { availableRecruits: { militia: 6 } },
  })
  expect(game.viewOf(0)?.viewVersion).toBe(2)
})

it('finishes the route of a disconnected player and starts the battle, which waits for its commands', () => {
  const { clock, game, send } = play(
    withMilitia(
      drawMatch({
        map: ['A.......', ...Array<string>(6).fill('........'), '.......B'],
        heroes: { a1: [2, 2], b1: [5, 2] },
      }),
      { a1: 9, b1: 3 },
    ),
  )
  const route = path([3, 2], [4, 2], [5, 2])
  send('a', { type: 'hero.move', heroId: 'a1', path: route })
  game.drop('a')
  const deliveries = route.map(() => {
    clock.advance(stepIntervalMs)
    return game.tick()
  })
  // The hero stops next to the enemy; the battle is not decided by the steps.
  expect(deliveries).toEqual([[], [], []])

  expect(game.admit('a2', { resumeToken: 'token-1' }).ok).toBe(true)
  expect(JSON.parse(game.viewOf(0)?.ownPlayer ?? '').heroes).toMatchObject([
    {
      position: { x: 4, y: 2 },
      activePath: null,
      army: { stacks: [{ unitTypeId: 'militia', count: 9 }] },
    },
  ])
})

describe('the end of a match', () => {
  const result = { winnerId: 'a', reason: 'town' }

  it('announces a capture once for each player', () => {
    const { clock, game, send } = play(beforeCapture)
    send('a', capture)
    clock.advance(stepIntervalMs)
    const deliveries = game.tick()
    for (const id of ['a', 'b']) {
      expect(
        deliveries
          .filter(({ connectionId }) => connectionId === id)
          .map(({ message }) => message),
      ).toEqual([{ type: 'match.ended', result }])
    }
    expect(game.phase).toBe('ended')

    game.drop('b')
    clock.advance(reconnectWindowMs)
    expect(game.tick()).toEqual([])
    expect(JSON.parse(game.viewOf(1)?.result ?? '')).toEqual(result)
  })

  it('is the disconnect when its deadline and a capture fall together', () => {
    const { clock, game, send } = play(beforeCapture)
    game.drop('b')
    send('a', capture)
    clock.advance(reconnectWindowMs)
    const ended = {
      type: 'match.ended',
      result: { winnerId: null, reason: 'disconnect' },
    }
    expect(game.tick()).toEqual([{ connectionId: 'a', message: ended }])
    clock.advance(stepIntervalMs)
    expect(game.tick()).toEqual([])
  })

  it('is the turn limit when it is reached before the deadline', () => {
    const lastTurn = deepFreeze({
      ...field,
      turns: { ...field.turns, turn: turnLimit },
    })
    const { clock, game, send } = play(lastTurn)
    send('b', { type: 'turn.ready' })
    game.drop('b')
    clock.advance(reconnectWindowMs)
    expect(send('a', { type: 'turn.ready' })).toMatchObject([
      {
        connectionId: 'a',
        message: { type: 'match.ended', result: { reason: 'turn_limit' } },
      },
    ])
    expect(game.tick()).toEqual([])
  })
})

/** A match that the real rules start with these settings. */
function startWith(changes: MatchSettingChanges) {
  let players = 0
  let ids = 0
  let requests = 0
  const game = new GameSession({
    balance: defaultBalance,
    clock: new ManualClock(),
    createEngine: (balance) =>
      createMatchEngine({
        balance,
        createId: () => `id-${++ids}`,
        createSeed: () => 1,
      }),
    settings: createSettingsStore(defaultMatchSettings(defaultBalance)),
    log: createRecordingLog(),
    createPlayerId: () => (players++ === 0 ? 'a' : 'b'),
    createResumeToken: () => `token-${players}`,
  })
  const send = (connectionId: 'a' | 'b', command: ClientCommand) =>
    game.receive(connectionId, {
      requestId: `request-${++requests}`,
      expectedViewVersion:
        game.viewOf(connectionId === 'a' ? 0 : 1)?.viewVersion ?? 0,
      command,
    })
  for (const id of ['a', 'b'] as const) game.admit(id, {})
  send('a', { type: 'lobby.configure', changes })
  for (const id of ['a', 'b'] as const) {
    send(id, { type: 'lobby.ready', ready: true, settingsRevision: 1 })
  }
  const view = () => {
    const serialized = game.viewOf(0)
    if (serialized === undefined) throw new Error('No match started')
    const tiles: TileView[] = serialized.tiles.map((tile) => JSON.parse(tile))
    return {
      week: serialized.week,
      own: JSON.parse(serialized.ownPlayer),
      visibleTiles: tiles.filter((tile) => tile.visibility === 'visible')
        .length,
    }
  }
  const endTurn = () => {
    for (const id of ['a', 'b'] as const) send(id, { type: 'turn.ready' })
  }
  return { view, endTurn }
}

describe('the rule settings of a match', () => {
  it('reach its start and every turn change', () => {
    const { view, endTurn } = startWith({
      movementPerTurn: 12,
      turnsPerWeek: 2,
      startingResources: { gold: 50, wood: 7 },
      dailyIncome: { gold: 9, wood: 0 },
    })
    expect(view().own).toMatchObject({
      resources: { gold: 50, wood: 7 },
      heroes: [{ movementRemaining: 12 }, {}],
    })

    endTurn()
    expect(view()).toMatchObject({
      week: 1,
      own: {
        resources: { gold: 59, wood: 7 },
        heroes: [{ movementRemaining: 12 }, {}],
      },
    })

    endTurn()
    expect(view().week).toBe(2)
  })

  it('decide how far the players see', () => {
    const seen = (visionRadius: number) =>
      startWith({ visionRadius }).view().visibleTiles
    expect(seen(2)).toBeLessThan(seen(8))
  })
})
