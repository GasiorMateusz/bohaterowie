import type { ClientCommand } from '@heroes/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { ManualClock } from '../../kernel/index.js'
import {
  createFakeEngine,
  startingGold,
  type FakeEngine,
} from '../../tests/support/fake-engine.js'
import {
  createRecordingLog,
  type RecordingLog,
} from '../../tests/support/recording-log.js'
import { GameSession } from './index.js'

let clock: ManualClock
let engine: FakeEngine
let log: RecordingLog
let game: GameSession
let requests: number

beforeEach(() => {
  clock = new ManualClock()
  engine = createFakeEngine()
  log = createRecordingLog()
  requests = 0
  let players = 0
  let tokens = 0
  game = new GameSession({
    balance: defaultBalance,
    clock,
    engine,
    log,
    createPlayerId: () => `player-${++players}`,
    createResumeToken: () => `token-${++tokens}`,
  })
})

function send(
  connectionId: string,
  command: ClientCommand,
  options: { requestId?: string; version?: number } = {},
) {
  const seat = game.seatOf(connectionId)
  const current = seat === undefined ? 0 : versionOf(seat)
  return game.receive(connectionId, {
    requestId: options.requestId ?? `request-${++requests}`,
    expectedViewVersion: options.version ?? current,
    command,
  })
}

function versionOf(seat: 0 | 1): number {
  return game.viewOf(seat)?.viewVersion ?? 0
}

function goldOf(seat: 0 | 1): number {
  return JSON.parse(game.viewOf(seat)?.ownPlayer ?? '{}').resources.gold
}

function startMatch(): void {
  game.admit('a', {})
  game.admit('b', {})
  send('a', { type: 'lobby.ready', ready: true })
  send('b', { type: 'lobby.ready', ready: true })
  expect(game.phase).toBe('active')
}

describe('surrender', () => {
  beforeEach(startMatch)

  it('ends for both players with the opponent as winner', () => {
    expect(send('a', { type: 'match.surrender' })).toEqual([
      {
        connectionId: 'a',
        message: {
          type: 'match.ended',
          result: { winnerId: 'player-2', reason: 'surrender' },
        },
      },
      {
        connectionId: 'b',
        message: {
          type: 'match.ended',
          result: { winnerId: 'player-2', reason: 'surrender' },
        },
      },
    ])
  })
})

function rejection(connectionId: string, code: string) {
  return [
    {
      connectionId,
      message: { type: 'command.rejected', error: { code } },
    },
  ]
}

const spend = (count: number): ClientCommand => ({
  type: 'town.recruit',
  townId: 't',
  unitTypeId: 'archer',
  count,
})
const move: ClientCommand = { type: 'hero.move', heroId: 'h', path: [] }
const breakServer: ClientCommand = {
  type: 'hero.buyBack',
  townId: 't',
  heroId: 'h',
}
const win: ClientCommand = {
  type: 'army.exchange',
  source: { kind: 'hero', heroId: 'h' },
  target: { kind: 'hero', heroId: 'i' },
  units: [],
  items: [],
}

describe('admission', () => {
  it.each([5, null, '', 'x'.repeat(129), { value: 'token-1' }])(
    'refuses the malformed token %j even while a seat is free',
    (resumeToken) => {
      expect(game.admit('a', { resumeToken })).toMatchObject({
        ok: false,
        violation: { code: 'PLAYER_NOT_FOUND' },
      })
      expect(game.publicState.playerCount).toBe(0)
    },
  )

  it('frees a seat in the lobby at once', () => {
    game.admit('a', {})
    game.admit('b', {})
    game.drop('a')
    expect(game.publicState.seats).toEqual([
      { seat: 1, connected: true, ready: false },
    ])
    expect(game.admit('c', {}).ok).toBe(true)
  })

  it('takes the seat from a connection that is still open', () => {
    startMatch()
    expect(game.admit('a2', { resumeToken: 'token-1' })).toEqual({
      ok: true,
      value: { resumeToken: 'token-1', replacedConnectionId: 'a' },
    })
    expect(send('a', spend(1))).toEqual([])
    expect(goldOf(0)).toBe(startingGold)
    game.drop('a')
    expect(game.publicState.seats[0]).toMatchObject({ connected: true })
  })
})

describe('starting a match', () => {
  it('starts one match with views of version 1', () => {
    startMatch()
    expect(engine.startedMatches).toBe(1)
    expect(game.viewOf(0)?.matchId).toBe(game.viewOf(1)?.matchId)
    expect([versionOf(0), versionOf(1)]).toEqual([1, 1])
    expect(game.publicState.seats.map(({ ready }) => ready)).toEqual([
      false,
      false,
    ])
  })

  it('keeps the lobby usable when no map can be generated', () => {
    game.admit('a', {})
    game.admit('b', {})
    engine.failNextStart = true
    send('a', { type: 'lobby.ready', ready: true })
    const answer = send('b', { type: 'lobby.ready', ready: true })

    expect(answer).toMatchObject(rejection('b', 'INTERNAL_ERROR'))
    expect(JSON.stringify(answer)).not.toContain('internal detail')
    expect(log.failures).toHaveLength(1)
    expect(game.publicState).toMatchObject({
      phase: 'lobby',
      seats: [{ ready: true }, { ready: false }],
    })

    send('b', { type: 'lobby.ready', ready: true })
    expect(game.phase).toBe('active')
  })
})

describe('commands', () => {
  it('changes only the view of the player who can see the effect', () => {
    startMatch()
    const opponentView = game.viewOf(1)
    expect(send('a', spend(10))).toEqual([])
    expect(goldOf(0)).toBe(startingGold - 10)
    expect(versionOf(0)).toBe(2)
    expect(game.viewOf(1)).toBe(opponentView)
  })

  it('rejects match commands in the lobby and readiness in a match', () => {
    game.admit('a', {})
    expect(send('a', spend(1))).toMatchObject(rejection('a', 'INVALID_PHASE'))
    game.drop('a')
    startMatch()
    expect(send('a', { type: 'lobby.ready', ready: false })).toMatchObject(
      rejection('a', 'INVALID_PHASE'),
    )
  })

  it('repeats a rejection even when the command has become legal', () => {
    game.admit('a', {})
    const unready: ClientCommand = { type: 'lobby.ready', ready: false }
    const first = send('a', unready, { requestId: 'r' })
    expect(first).toMatchObject(rejection('a', 'ILLEGAL_ACTION'))
    send('a', { type: 'lobby.ready', ready: true })
    expect(send('a', unready, { requestId: 'r' })).toEqual(first)
    expect(game.publicState.seats[0]?.ready).toBe(true)
  })

  it('answers a malformed request without repeating its content', () => {
    startMatch()
    const answer = game.receive('a', { requestId: 'r', command: 'evil' })
    expect(answer).toMatchObject(rejection('a', 'INVALID_REQUEST'))
    expect(answer).toMatchObject([
      { message: { requestId: 'r', error: { currentViewVersion: 1 } } },
    ])
    expect(JSON.stringify(answer)).not.toContain('evil')
  })

  it('executes a valid command that is based on an older view', () => {
    startMatch()
    send('a', spend(1))
    expect(send('a', spend(1), { version: 1 })).toEqual([])
    expect(goldOf(0)).toBe(startingGold - 2)
  })

  it('reports STALE_STATE only when an older view led to a violation', () => {
    startMatch()
    send('a', spend(1))
    const tooMuch = spend(startingGold)
    expect(send('a', tooMuch, { version: 1 })).toMatchObject(
      rejection('a', 'STALE_STATE'),
    )
    expect(send('a', tooMuch, { version: 2 })).toMatchObject(
      rejection('a', 'INSUFFICIENT_RESOURCES'),
    )
    expect(send('a', spend(1), { version: 3 })).toMatchObject(
      rejection('a', 'INVALID_REQUEST'),
    )
    expect(goldOf(0)).toBe(startingGold - 1)
  })

  it('leaves everything unchanged after an unexpected error', () => {
    startMatch()
    const before = game.viewOf(0)
    const answer = send('a', breakServer)
    expect(answer).toMatchObject(rejection('a', 'INTERNAL_ERROR'))
    expect(JSON.stringify(answer)).not.toContain('internal detail')

    engine.failNextProjection = true
    expect(send('a', spend(5))).toMatchObject(rejection('a', 'INTERNAL_ERROR'))
    expect(game.viewOf(0)).toBe(before)
    expect(log.failures).toHaveLength(2)
    send('a', spend(1))
    expect(goldOf(0)).toBe(startingGold - 1)
  })

  it('logs every decision with the turn', () => {
    startMatch()
    log.commands.length = 0
    send('a', spend(1), { requestId: 'r1' })
    send('a', spend(1), { requestId: 'r1' })
    send('a', spend(2), { requestId: 'r1' })
    game.receive('b', 'nonsense')
    const entry = { playerId: 'player-1', turn: 1, requestId: 'r1' }
    expect(log.commands).toEqual([
      { ...entry, command: 'town.recruit', decision: 'ACCEPTED' },
      { ...entry, command: 'town.recruit', decision: 'REPEATED' },
      { ...entry, command: 'town.recruit', decision: 'REQUEST_ID_REUSED' },
      {
        playerId: 'player-2',
        turn: 1,
        requestId: '',
        command: null,
        decision: 'INVALID_REQUEST',
      },
    ])
  })
})

describe('repeated requests', () => {
  beforeEach(startMatch)

  it('applies an accepted command once and stays silent', () => {
    send('a', spend(10), { requestId: 'r' })
    expect(send('a', spend(10), { requestId: 'r' })).toEqual([])
    expect(goldOf(0)).toBe(startingGold - 10)
  })

  it('refuses another command under the same id and keeps the first', () => {
    send('a', spend(10), { requestId: 'r' })
    expect(send('a', spend(11), { requestId: 'r' })).toMatchObject(
      rejection('a', 'REQUEST_ID_REUSED'),
    )
    expect(send('a', spend(10), { requestId: 'r' })).toEqual([])
    expect(goldOf(0)).toBe(startingGold - 10)
  })

  it('keeps the ids of the two players apart', () => {
    send('a', spend(10), { requestId: 'r' })
    expect(send('b', spend(20), { requestId: 'r' })).toEqual([])
    expect([goldOf(0), goldOf(1)]).toEqual([
      startingGold - 10,
      startingGold - 20,
    ])
  })

  it('remembers requests across a reconnect', () => {
    send('a', spend(10), { requestId: 'r' })
    game.drop('a')
    game.admit('a2', { resumeToken: 'token-1' })
    expect(send('a2', spend(10), { requestId: 'r' })).toEqual([])
    expect(goldOf(0)).toBe(startingGold - 10)
  })
})

describe('time', () => {
  beforeEach(startMatch)

  it('advances once per interval and never catches up', () => {
    clock.advance(249)
    game.tick()
    expect(engine.steps).toBe(0)
    clock.advance(1)
    game.tick()
    game.tick()
    expect(engine.steps).toBe(1)
    clock.advance(1_000)
    game.tick()
    game.tick()
    expect(engine.steps).toBe(2)
  })

  it('keeps the rhythm when a tick is a little late', () => {
    clock.advance(270)
    game.tick()
    clock.advance(230)
    game.tick()
    expect(engine.steps).toBe(2)
  })

  it('shows a step only to the player who can see it', () => {
    send('a', move)
    const views = [game.viewOf(0), game.viewOf(1)]
    clock.advance(250)
    game.tick()
    expect(game.viewOf(0)).not.toBe(views[0])
    expect(game.viewOf(1)).toBe(views[1])
  })

  it('ends the match exactly once when a reconnect window runs out', () => {
    game.drop('a')
    clock.advance(59_999)
    expect(game.tick()).toEqual([])
    expect(game.phase).toBe('active')
    clock.advance(1)
    const result = { winnerId: null, reason: 'disconnect' }
    expect(game.tick()).toEqual([
      { connectionId: 'b', message: { type: 'match.ended', result } },
    ])
    expect(game.tick()).toEqual([])
    expect(JSON.parse(game.viewOf(1)?.result ?? '')).toEqual(result)
  })

  it('ends the match when one player returns after the other ran out', () => {
    game.drop('a')
    clock.advance(30_000)
    game.drop('b')
    clock.advance(30_000)
    expect(game.admit('b2', { resumeToken: 'token-2' }).ok).toBe(true)
    expect(game.tick()).toMatchObject([
      { connectionId: 'b2', message: { type: 'match.ended' } },
    ])
  })
})

describe('after the end', () => {
  beforeEach(() => {
    startMatch()
    game.drop('b')
    game.admit('b2', { resumeToken: 'token-2' })
  })

  it('tells both players and accepts nothing more', () => {
    const result = { winnerId: 'player-1', reason: 'town' }
    expect(send('a', win)).toEqual([
      { connectionId: 'a', message: { type: 'match.ended', result } },
      { connectionId: 'b2', message: { type: 'match.ended', result } },
    ])
    expect(game.phase).toBe('ended')
    const views = [game.viewOf(0), game.viewOf(1)]
    const late: ClientCommand[] = [
      spend(1),
      win,
      { type: 'lobby.ready', ready: true },
    ]
    for (const command of late) {
      expect(send('a', command)).toMatchObject(rejection('a', 'INVALID_PHASE'))
    }
    expect([game.viewOf(0), game.viewOf(1)]).toEqual(views)
  })

  it('moves nothing any more', () => {
    send('a', move)
    send('a', win)
    const views = [game.viewOf(0), game.viewOf(1)]
    clock.advance(1_000)
    expect(game.tick()).toEqual([])
    expect(engine.steps).toBe(0)
    expect(game.viewOf(0)).toBe(views[0])
    expect(game.viewOf(1)).toBe(views[1])
  })

  it('refuses every newcomer and every token', () => {
    send('a', win)
    game.drop('a')
    for (const options of [{}, { resumeToken: 'token-1' }]) {
      expect(game.admit('c', options)).toMatchObject({
        ok: false,
        violation: { code: 'MATCH_NOT_FOUND' },
      })
    }
    clock.advance(60_000)
    expect(game.tick()).toEqual([])
  })
})

describe('route previews', () => {
  beforeEach(startMatch)

  it('answers only the requester and changes no view', () => {
    const versions = [versionOf(0), versionOf(1)]
    const deliveries = send(
      'a',
      { type: 'hero.previewRoute', heroId: 'h', target: { x: 1, y: 1 } },
      { requestId: 'preview-1' },
    )
    expect(deliveries).toEqual([
      {
        connectionId: 'a',
        message: {
          type: 'route.preview',
          requestId: 'preview-1',
          heroId: 'h',
          target: { x: 1, y: 1 },
          path: [{ x: 1, y: 1 }],
          totalCost: 1,
        },
      },
    ])
    expect([versionOf(0), versionOf(1)]).toEqual(versions)
  })

  it('answers a repeated request id again, because a preview changes nothing', () => {
    const preview: ClientCommand = {
      type: 'hero.previewRoute',
      heroId: 'h',
      target: { x: 1, y: 1 },
    }
    expect(send('a', preview, { requestId: 'same' })).toHaveLength(1)
    expect(send('a', preview, { requestId: 'same' })).toHaveLength(1)
  })
})
