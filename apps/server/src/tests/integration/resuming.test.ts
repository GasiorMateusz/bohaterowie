import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from 'vitest'
import type { GameState } from '../../application/match/index.js'
import { defaultBalance } from '../../config/balance.js'
import { startingGold } from '../support/fake-engine.js'
import { eventually } from './support/eventually.js'
import { startFreezingProxy } from './support/freezing-proxy.js'
import {
  joinGame,
  refusalOf,
  startMatch,
  type TestClient,
} from './support/test-client.js'
import { startTestServer, type TestServer } from './support/test-server.js'

let server: TestServer
let first: TestClient
let second: TestClient

beforeEach(async () => {
  server = await startTestServer()
  const clients = await startMatch(server.port)
  first = clients[0]
  second = clients[1]
})
afterEach(() => server.stop())

function resume(resumeToken: unknown): Promise<TestClient> {
  return joinGame(server.port, {
    method: 'joinById',
    roomId: first.room.roomId,
    options: { resumeToken },
  })
}

async function spend(client: TestClient, count: number): Promise<void> {
  const { gold } = client.ownPlayer.resources
  client.send({
    type: 'town.recruit',
    townId: 't',
    unitTypeId: 'archer',
    count,
  })
  await eventually(
    'the Gold is spent',
    () => client.ownPlayer.resources.gold === gold - count,
  )
}

async function dropSecond(): Promise<void> {
  await second.leave(false)
  await eventually(
    'the first player sees the disconnect',
    () => first.room.state.seats[1]?.connected === false,
  )
}

describe('resuming a match', () => {
  it('returns to the same seat with the complete current view', async () => {
    await spend(second, 7)
    const { ownPlayer: before } = second
    await dropSecond()
    server.clock.advance(59_999)

    const returned = await resume(second.resumeToken)
    await eventually('the view arrives', () => returned.view !== undefined)
    expect(returned.ownPlayer).toEqual(before)
    expect(returned.ownPlayer.resources.gold).toBe(startingGold - 7)
    expect(returned.view).toMatchObject({ viewVersion: 2, phase: 'active' })
    expect(Array.from(returned.view?.tiles ?? [])).toEqual(
      Array.from(second.view?.tiles ?? []),
    )
    await eventually(
      'the first player sees the return',
      () => first.room.state.seats[1]?.connected === true,
    )

    await spend(returned, 1)
    expect(returned.view?.viewVersion).toBe(3)
    server.clock.advance(60_000)
    await spend(first, 1)
    expect(first.room.state.phase).toBe('active')
  })

  it('shows the exact map when it changes right after the return', async () => {
    const { engine, clock } = server
    const { id } = first.ownPlayer
    const { advance } = engine
    let latest: GameState | undefined
    // Every step moves a marker over the map and makes the next step due, so
    // the first patch after the return certainly contains changed tiles.
    const keepMoving: typeof advance = (state) => {
      clock.advance(defaultBalance.stepIntervalMs)
      const update = advance({ ...state, routeOrder: [id] })
      latest = update.state
      return update
    }

    let current = first
    for (let attempt = 0; attempt < 3; attempt += 1) {
      // Closing a replaced connection would cause a patch without changes.
      await current.leave(false)
      await eventually(
        'the seat is empty',
        () => second.room.state.seats[0]?.connected === false,
      )
      engine.advance = keepMoving
      clock.advance(defaultBalance.stepIntervalMs)
      current = await resume(current.resumeToken)
      const { wood } = current.ownPlayer.resources
      await eventually(
        'the map changes',
        () => current.ownPlayer.resources.wood > wood,
      )
      engine.advance = (state) => ({ state, messages: [] })
      if (latest === undefined) throw new Error('Nothing has moved')
      const projection = engine.project(latest, id)
      await eventually(
        'the last step arrives',
        () =>
          current.ownPlayer.resources.wood ===
          projection.ownPlayer.resources.wood,
      )
      const { tiles, ownPlayer, visibleEnemies, ...rest } = projection
      expect(Array.from(current.view?.tiles ?? [])).toEqual(
        tiles.map((tile) => JSON.stringify(tile)),
      )
      expect(current.ownPlayer).toEqual(ownPlayer)
      expect(current.view).toMatchObject({
        ...rest,
        visibleEnemies: JSON.stringify(visibleEnemies),
      })
    }
  })

  it('refuses a return after 60 seconds and ends in a draw', async () => {
    await dropSecond()
    server.clock.advance(60_000)
    expect(await refusalOf(resume(second.resumeToken))).toMatch(
      /^(PLAYER|MATCH)_NOT_FOUND$/,
    )
    const result = { winnerId: null, reason: 'disconnect' }
    await eventually('the match ends', () => first.messages.length > 0)
    expect(first.messages).toEqual([{ type: 'match.ended', result }])
    expect(first.room.state.phase).toBe('ended')
    expect(JSON.parse(first.view?.result ?? '')).toEqual(result)
  })

  it('refuses tokens that are malformed or unknown', async () => {
    await dropSecond()
    for (const token of [5, null, '', 'x'.repeat(200), 'unknown', ['a']]) {
      expect(await refusalOf(resume(token))).toBe('PLAYER_NOT_FOUND')
    }
    expect(first.room.state.seats[1]?.connected).toBe(false)
  })

  it('replaces a connection that is still open', async () => {
    const returned = await resume(first.resumeToken)
    await eventually(
      'the old connection closes',
      () => first.closeCode !== undefined,
    )
    expect(first.closeCode).toBe(4100)
    await spend(returned, 1)
    expect(second.room.state.seats[0]?.connected).toBe(true)
  })

  it('replaces a dead connection that still looks open', async () => {
    const proxy = await startFreezingProxy(server.port)
    onTestFinished(() => proxy.stop())
    const dying = await joinGame(proxy.port, {
      method: 'joinById',
      roomId: first.room.roomId,
      options: { resumeToken: first.resumeToken },
    })
    await eventually('the view arrives', () => dying.view !== undefined)
    proxy.freeze()

    const returned = await resume(first.resumeToken)
    await eventually('the view arrives', () => returned.view !== undefined)
    await spend(returned, 7)

    // Both were on their way when the connection was replaced.
    const received = dying.frames.length
    dying.send({ type: 'turn.ready' })
    proxy.unfreeze()
    await eventually(
      'the dead connection closes',
      () => dying.closeCode !== undefined,
    )
    expect(dying.closeCode).toBe(4100)
    expect(dying.frames.slice(received)).toEqual([])

    await spend(returned, 1)
    expect(returned.ownPlayer).toMatchObject({
      ready: false,
      resources: { gold: startingGold - 8 },
    })
    expect(second.room.state.seats[0]).toMatchObject({
      connected: true,
      ready: false,
    })
  })
})
