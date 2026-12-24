import type {
  CombatResolvedMessage,
  Coord,
  TileView,
  VisibleEnemyView,
} from '@heroes/shared'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it } from 'vitest'
import {
  createMatchEngine,
  type MatchEngine,
} from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { drawMatch, path, withMilitia } from '../support/match-fixture.js'
import { eventually } from './support/eventually.js'
import { joinGame, startMatch, type TestClient } from './support/test-client.js'
import { startServerWith, type TestServer } from './support/test-server.js'

let server: TestServer<MatchEngine>
afterEach(() => server.stop())

const realEngine = createMatchEngine({
  balance: defaultBalance,
  createId: randomUUID,
  createSeed: () => 7,
})

function heroOf(client: TestClient) {
  const [hero] = client.ownPlayer.heroes
  if (hero === undefined || hero.position === null) {
    throw new Error('The player has no active hero')
  }
  return { ...hero, position: hero.position }
}

function enemiesOf(client: TestClient): VisibleEnemyView[] {
  return JSON.parse(client.view?.visibleEnemies ?? '[]')
}

function combatOf(client: TestClient, index: number): CombatResolvedMessage {
  const message = client.messages[index]
  if (message?.type !== 'combat.resolved') {
    throw new Error(`Message ${index} does not report a fight`)
  }
  return message
}

/** Lets one step become due and waits until the owner sees its effect. */
async function step(owner: TestClient, target: Coord): Promise<void> {
  server.clock.advance(defaultBalance.stepIntervalMs)
  await eventually('the hero arrives', () => {
    const { position } = heroOf(owner)
    return position.x === target.x && position.y === target.y
  })
}

async function order(owner: TestClient, route: Coord[]): Promise<void> {
  const { id } = heroOf(owner)
  owner.send({ type: 'hero.move', heroId: id, path: route })
  await eventually(
    'the route is accepted',
    () => heroOf(owner).activePath?.length === route.length,
  )
}

/** A route over open tiles without objects, never back to a used tile. */
function findRoute(client: TestClient, length: number): Coord[] {
  const isOpen = new Map(
    Array.from(client.view?.tiles ?? [], (json) => {
      const { coord, blocked, visibleObject }: TileView = JSON.parse(json)
      const open = blocked === false && visibleObject === undefined
      return [`${coord.x},${coord.y}`, open] as const
    }),
  )
  const extend = (route: Coord[], from: Coord): Coord[] | undefined => {
    if (route.length === length) return route
    for (let y = from.y - 1; y <= from.y + 1; y += 1) {
      for (let x = from.x - 1; x <= from.x + 1; x += 1) {
        const isUsed = route.some((other) => other.x === x && other.y === y)
        if (isUsed || !isOpen.get(`${x},${y}`)) continue
        const found = extend([...route, { x, y }], { x, y })
        if (found !== undefined) return found
      }
    }
    return undefined
  }
  const route = extend([], heroOf(client).position)
  if (route === undefined) throw new Error('The map leaves no room for a walk')
  return route
}

it('shows a walk to its owner step by step and to nobody else', async () => {
  server = await startServerWith(realEngine)
  const [first, second] = await startMatch(server.port)
  expect(first.view?.matchId).toBe(second.view?.matchId)
  await delay(60)
  const frames = second.frames.length

  const route = findRoute(first, 3)
  await order(first, route)
  for (const [index, target] of route.entries()) {
    await step(first, target)
    expect(heroOf(first)).toMatchObject({
      movementRemaining: 7 - index,
      activePath: index === 2 ? null : route.slice(index + 1),
    })
  }

  await delay(60)
  expect(second.frames.length).toBe(frames)
  expect(second.hasReceived(heroOf(first).id)).toBe(false)
  expect(enemiesOf(second)).toEqual([])
})

it('plays a turn from recruiting to the next income', async () => {
  server = await startServerWith(realEngine)
  const [first, second] = await startMatch(server.port)
  await delay(60)
  const frames = second.frames.length
  const { id } = heroOf(first)
  const { town } = first.ownPlayer

  first.send({
    type: 'town.recruit',
    townId: town.id,
    unitTypeId: 'knight',
    count: 1,
  })
  await eventually(
    'the knight is in the garrison',
    () => first.ownPlayer.town.garrison.stacks.length === 3,
  )
  first.send({
    type: 'army.exchange',
    source: { kind: 'townGarrison', townId: town.id },
    target: { kind: 'hero', heroId: id },
    units: [{ unitTypeId: 'knight', count: 1, direction: 'sourceToTarget' }],
    items: [],
  })
  await eventually(
    'the knight joins the hero',
    () => heroOf(first).army.stacks.length === 3,
  )
  expect(first.ownPlayer.town.garrison).toEqual(town.garrison)

  const [target] = findRoute(first, 1)
  if (target === undefined) throw new Error('The route is empty')
  await order(first, [target])
  await step(first, target)
  await delay(60)
  expect(second.frames.length).toBe(frames)

  first.send({ type: 'turn.ready' })
  second.send({ type: 'turn.ready' })
  await eventually(
    'both players see the next turn',
    () => first.view?.turn === 2 && second.view?.turn === 2,
  )
  expect(first.ownPlayer.resources).toEqual({ gold: 15, wood: 10 })
  expect(second.ownPlayer.resources).toEqual({ gold: 25, wood: 12 })
  expect(heroOf(first)).toMatchObject({
    position: target,
    movementRemaining: 8,
  })
  expect(first.messages.concat(second.messages)).toEqual([])
})

it('shows a hero to the opponent as soon as it comes into sight', async () => {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      drawMatch({
        map: [
          'A.............',
          ...Array<string>(12).fill('..............'),
          '.............B',
        ],
        heroes: { a1: [1, 6], b1: [7, 6] },
        playerIds,
      }),
  })
  const [first, second] = await startMatch(server.port)
  await delay(60)
  const frames = second.frames.length
  await order(first, path([2, 6], [3, 6], [2, 6]))
  await step(first, { x: 2, y: 6 })
  await delay(60)
  expect(second.frames.length).toBe(frames)

  const startedAt = performance.now()
  server.clock.advance(defaultBalance.stepIntervalMs)
  await eventually(
    'the opponent sees the hero',
    () => enemiesOf(second).length === 1,
  )
  expect(performance.now() - startedAt).toBeLessThan(1_000)
  expect(enemiesOf(second)[0]?.heroes).toMatchObject([
    { id: 'a1', position: { x: 3, y: 6 } },
  ])

  await step(first, { x: 2, y: 6 })
  await eventually(
    'the hero is out of sight again',
    () => enemiesOf(second).length === 0,
  )
})

/** What the client already shows at the moment when each message arrives. */
function recordViewsAtMessages(client: TestClient) {
  const views: { hero: unknown; result: string | undefined }[] = []
  for (const type of ['combat.resolved', 'match.ended']) {
    client.room.onMessage(type, () => {
      const [hero] = client.ownPlayer.heroes
      views.push({
        hero: [hero?.status, hero?.army.stacks[0]?.count],
        result: client.view?.result,
      })
    })
  }
  return views
}

it('reports a hero fight and a capture to both players', async () => {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      withMilitia(
        drawMatch({
          map: ['A.....', '......', '......', '......', '......', '.....B'],
          heroes: { a1: [2, 2], b1: [3, 3] },
          playerIds,
        }),
        { a1: 40, b1: 10 },
      ),
  })
  const [first, second] = await startMatch(server.port)
  const { id: winnerId } = first.ownPlayer
  const viewsOfFirst = recordViewsAtMessages(first)
  const viewsOfSecond = recordViewsAtMessages(second)
  const messagesArrive = (count: number) =>
    eventually(`both players have ${count} messages`, () =>
      [first, second].every(({ messages }) => messages.length === count),
    )

  await order(first, path([3, 3]))
  await step(first, { x: 3, y: 3 })
  await messagesArrive(1)
  // 40 * 0.8 * 10 / 40 = 8 of the winner, and everything of the loser.
  const own = [{ unitTypeId: 'militia', count: 8 }]
  const enemy = [{ unitTypeId: 'militia', count: 10 }]
  const { combatId } = combatOf(first, 0)
  const fight = {
    type: 'combat.resolved',
    combatId,
    winnerId,
    continuation: 'stopped',
  }
  expect(first.messages).toEqual([
    { ...fight, outcome: 'win', ownLosses: own, enemyLosses: enemy },
  ])
  expect(second.messages).toEqual([
    { ...fight, outcome: 'loss', ownLosses: enemy, enemyLosses: own },
  ])
  await eventually(
    'the loser sees its hero defeated',
    () => second.ownPlayer.heroes[0]?.status === 'defeated',
  )
  expect(second.ownPlayer.heroes[0]?.position).toBeNull()
  expect(enemiesOf(second)).toEqual([])
  expect(enemiesOf(first)).toMatchObject([{ heroes: [] }])

  await order(first, path([4, 4], [5, 5]))
  await step(first, { x: 4, y: 4 })
  await step(first, { x: 5, y: 5 })
  await messagesArrive(3)
  const garrison = [
    { unitTypeId: 'militia', count: 5 },
    { unitTypeId: 'archer', count: 2 },
  ]
  // The owner of the town has no hero left that could see the attacker.
  expect(combatOf(second, 1)).toEqual({
    type: 'combat.resolved',
    combatId: combatOf(first, 1).combatId,
    outcome: 'loss',
    winnerId,
    ownLosses: garrison,
    continuation: 'stopped',
  })
  expect(combatOf(first, 1)).toMatchObject({
    outcome: 'win',
    winnerId,
    enemyLosses: garrison,
  })
  const ended = { type: 'match.ended', result: { winnerId, reason: 'town' } }
  for (const client of [first, second]) {
    expect(client.messages[2]).toEqual(ended)
    expect(JSON.parse(client.view?.result ?? '')).toEqual(ended.result)
  }

  // Each message follows the state that it is about. The winner of the second
  // fight has lost floor(32 * 0.8 * 9 / 32) = 7 more.
  const result = JSON.stringify(ended.result)
  expect(viewsOfFirst).toEqual([
    { hero: ['active', 32], result: '' },
    { hero: ['active', 25], result },
    { hero: ['active', 25], result },
  ])
  expect(viewsOfSecond).toEqual([
    { hero: ['defeated', undefined], result: '' },
    { hero: ['defeated', undefined], result },
    { hero: ['defeated', undefined], result },
  ])

  const next = await joinGame(server.port)
  expect(next.room.roomId).not.toBe(first.room.roomId)
  expect(next.room.state.phase).toBe('lobby')
})
