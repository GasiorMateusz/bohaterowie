import { matchMaker } from 'colyseus'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { eventually } from './support/eventually.js'
import {
  joinGame,
  refusalOf,
  startMatch,
  type JoinMethod,
  type TestClient,
} from './support/test-client.js'
import { startTestServer, type TestServer } from './support/test-server.js'
import { vanishDuringJoin } from './support/vanishing-device.js'

let server: TestServer

beforeEach(async () => {
  server = await startTestServer()
})
afterEach(() => server.stop())

async function roomCount(): Promise<number> {
  return (await matchMaker.query({})).length
}

/** The answers to a device that tries every way in. */
async function tryEverything(roomId: string): Promise<Record<string, string>> {
  const answers: Record<string, string> = {}
  const methods: JoinMethod[] = ['join', 'joinById', 'joinOrCreate', 'create']
  for (const method of methods) {
    answers[method] = await refusalOf(joinGame(server.port, { method, roomId }))
  }
  answers.reconnect = await askToReconnect(roomId)
  return answers
}

/** Colyseus' own reconnection, which would go around the resume token. */
async function askToReconnect(roomId: string): Promise<string> {
  const response = await fetch(
    `http://127.0.0.1:${server.port}/matchmake/reconnect/${roomId}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reconnectionToken: 'token' }),
    },
  )
  return (await response.json()).error
}

const refusedEverywhere = {
  join: 'MATCH_FULL',
  joinById: 'MATCH_FULL',
  joinOrCreate: 'invalid method "joinOrCreate"',
  create: 'invalid method "create"',
  reconnect: 'invalid method "reconnect"',
}

describe('joining the game room', () => {
  it('puts two real clients in the room that the server created', async () => {
    const first = await joinGame(server.port)
    const second = await joinGame(server.port)

    expect(second.room.roomId).toBe(first.room.roomId)
    await eventually(
      'both clients see two players',
      () =>
        first.room.state.playerCount === 2 &&
        second.room.state.playerCount === 2,
    )
    expect(first.view).toBeUndefined()
    expect(first.resumeToken.length).toBeGreaterThanOrEqual(22)
    expect(second.resumeToken).not.toBe(first.resumeToken)
  })

  it('refuses a third device in the lobby and during a match', async () => {
    const first = await joinGame(server.port)
    const second = await joinGame(server.port)
    const { roomId } = first.room
    expect(await tryEverything(roomId)).toEqual(refusedEverywhere)

    first.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
    second.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
    await eventually('the match starts', () => first.view !== undefined)
    expect(await tryEverything(roomId)).toEqual(refusedEverywhere)

    await second.leave(false)
    await eventually(
      'the seat is empty',
      () => first.room.state.seats[1]?.connected === false,
    )
    expect(await tryEverything(roomId)).toEqual(refusedEverywhere)
    expect(first.room.state.playerCount).toBe(2)
    expect(await roomCount()).toBe(1)
  })

  it('gives the last seat to only one of many simultaneous devices', async () => {
    const answers = await Promise.all(
      Array.from({ length: 6 }, () => refusalOf(joinGame(server.port))),
    )
    expect(answers.sort()).toEqual([
      'JOINED',
      'JOINED',
      ...Array<string>(4).fill('MATCH_FULL'),
    ])
  })

  it('leaks no seat when devices vanish while they join', async () => {
    for (let device = 0; device < 4; device += 1) {
      await vanishDuringJoin(server.port)
    }
    const open: TestClient[] = []
    await eventually('two devices get a seat', async () => {
      await joinGame(server.port).then(
        (client) => open.push(client),
        () => undefined,
      )
      return open.length === 2
    })
    expect(open[1]?.room.state.playerCount).toBe(2)
  })

  it('keeps a place for a device only briefly', async () => {
    // An unused place delays the shutdown; waiting for it here would be slow.
    const [listing] = await matchMaker.query({})
    const room = matchMaker.getLocalRoomById(listing?.roomId ?? '')
    expect(room?.seatReservationTimeout).toBe(5)
  })

  it('releases the seat of a player who leaves the lobby', async () => {
    const first = await joinGame(server.port)
    const second = await joinGame(server.port)
    first.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
    await first.leave(false)
    await eventually(
      'the first seat is free',
      () => second.room.state.playerCount === 1,
    )
    expect(second.room.state.seats[0]).toMatchObject({ seat: 1, ready: false })

    const { resumeToken } = first
    expect(
      await refusalOf(joinGame(server.port, { options: { resumeToken } })),
    ).toBe('PLAYER_NOT_FOUND')
    const third = await joinGame(server.port)
    await eventually(
      'the newcomer is not ready',
      () => third.room.state.seats[0]?.ready === false,
    )
  })

  it('starts one match for two players who get ready together', async () => {
    const [first, second] = await startMatch(server.port)
    expect(first.view?.matchId).toBe('match-1')
    expect(second.view?.matchId).toBe('match-1')
    expect(first.view?.tiles).toHaveLength(400)
    expect(server.engine.startedMatches).toBe(1)
  })

  it('answers the sender and keeps the lobby when a start fails', async () => {
    const first = await joinGame(server.port)
    const second = await joinGame(server.port)
    first.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
    await eventually(
      'the first player is ready',
      () => second.room.state.seats[0]?.ready === true,
    )
    server.engine.failNextStart = true
    const requestId = second.send({
      type: 'lobby.ready',
      ready: true,
      settingsRevision: 0,
    })
    await eventually(
      'the sender gets an error',
      () => second.rejections(requestId)[0] === 'INTERNAL_ERROR',
    )
    second.send({ type: 'lobby.ready', ready: true, settingsRevision: 0 })
    await eventually('the match starts', () => first.view !== undefined)
  })
})
