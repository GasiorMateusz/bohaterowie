import { matchMaker } from 'colyseus'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createSettingsStore } from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { defaultMatchSettings } from '../../config/match-settings.js'
import {
  SessionRoom,
  type SessionRoomContext,
} from '../../transport/colyseus/session-room.js'
import { eventually } from './support/eventually.js'
import {
  joinGame,
  refusalOf,
  startMatch,
  type TestClient,
} from './support/test-client.js'
import { startTestServer, type TestServer } from './support/test-server.js'

let server: TestServer

beforeEach(async () => {
  server = await startTestServer()
})
afterEach(() => server.stop())

async function win(winner: TestClient, loser: TestClient): Promise<void> {
  const hero = { kind: 'hero', heroId: 'h' } as const
  winner.send({
    type: 'army.exchange',
    source: hero,
    target: hero,
    units: [],
    items: [],
  })
  await eventually(
    'both players know the result',
    () => winner.messages.length === 1 && loser.messages.length === 1,
  )
}

it('opens a fresh lobby and keeps the old room for reading', async () => {
  const [first, second] = await startMatch(server.port)
  const oldRoomId = first.room.roomId
  await win(first, second)

  const result = { winnerId: first.ownPlayer.id, reason: 'town' }
  for (const client of [first, second]) {
    expect(client.messages).toEqual([{ type: 'match.ended', result }])
    expect(client.room.state.phase).toBe('ended')
    expect(client.view?.phase).toBe('ended')
    expect(JSON.parse(client.view?.result ?? '')).toEqual(result)
  }

  const late = first.send({ type: 'turn.ready' })
  await eventually(
    'a late command is rejected',
    () => first.rejections(late)[0] === 'INVALID_PHASE',
  )
  const oldRoom = { method: 'joinById', roomId: oldRoomId } as const
  const { resumeToken } = second
  expect(await refusalOf(joinGame(server.port, oldRoom))).toBe(
    'MATCH_NOT_FOUND',
  )
  expect(
    await refusalOf(
      joinGame(server.port, { ...oldRoom, options: { resumeToken } }),
    ),
  ).toBe('MATCH_NOT_FOUND')
  expect(
    await refusalOf(joinGame(server.port, { options: { resumeToken } })),
  ).toBe('PLAYER_NOT_FOUND')

  const next = await joinGame(server.port)
  expect(next.room.roomId).not.toBe(oldRoomId)
  await eventually(
    'the lobby is empty',
    () => next.room.state.playerCount === 1,
  )
  expect(next.room.state.phase).toBe('lobby')
  expect(next.view).toBeUndefined()

  await first.leave()
  await second.leave()
  await next.leave()
  const [third, fourth] = await startMatch(server.port)
  expect(third.room.roomId).toBe(next.room.roomId)
  expect(third.view?.matchId).toBe('match-2')
  expect(fourth.view?.matchId).toBe('match-2')
})

it('lets a player join the next lobby as soon as the result arrives', async () => {
  const [first, second] = await startMatch(server.port)
  const joined = new Promise<string>((resolve, reject) => {
    second.room.onMessage('match.ended', () => {
      joinGame(server.port).then(({ room }) => resolve(room.roomId), reject)
    })
  })
  await win(first, second)
  expect(await joined).not.toBe(first.room.roomId)
})

it('holds the result back until the next lobby is open', async () => {
  let finishOpening = () => {}
  const opening = new Promise<void>((resolve) => {
    finishOpening = resolve
  })
  const { clock, engine, log } = server
  class SlowRoom extends SessionRoom {
    protected override readonly context: SessionRoomContext = {
      session: {
        balance: defaultBalance,
        clock,
        createEngine: () => engine,
        log,
        settings: createSettingsStore(defaultMatchSettings(defaultBalance)),
        createPlayerId: randomUUID,
        createResumeToken: randomUUID,
      },
      pollIntervalMs: 5,
      openLobby: () => opening,
    }
  }
  matchMaker.defineRoomType('slow', SlowRoom)
  const { roomId } = await matchMaker.createRoom('slow', {})
  const [first, second] = await startMatch(server.port, {
    method: 'joinById',
    roomId,
  })

  const over = win(first, second)
  await eventually('the match is won', () =>
    log.commands.some(({ command }) => command === 'army.exchange'),
  )
  await delay(60)
  for (const { messages, room, view } of [first, second]) {
    expect(messages).toEqual([])
    expect(room.state.phase).toBe('active')
    expect(view?.result).toBe('')
  }
  finishOpening()
  await over
})

it('disposes the old room when its last reader leaves', async () => {
  const [first, second] = await startMatch(server.port)
  await second.leave(false)
  await eventually(
    'the opponent is gone',
    () => first.room.state.seats[1]?.connected === false,
  )
  server.clock.advance(60_000)
  await eventually('the match ends', () => first.messages.length === 1)
  expect(await matchMaker.query({})).toHaveLength(2)

  await first.leave()
  await eventually(
    'only the new lobby is left',
    async () => (await matchMaker.query({})).length === 1,
  )
  const next = await joinGame(server.port)
  expect(next.room.roomId).not.toBe(first.room.roomId)
})

it('replaces the room even when both players have disappeared', async () => {
  const [first, second] = await startMatch(server.port)
  await first.leave(false)
  await eventually(
    'the first player is gone',
    () => second.room.state.seats[0]?.connected === false,
  )
  await second.leave(false)
  server.clock.advance(60_000)
  await eventually('only a new lobby is left', async () => {
    const rooms = await matchMaker.query({})
    return rooms.length === 1 && rooms[0]?.roomId !== first.room.roomId
  })
})
