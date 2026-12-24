import type { Coord, TileView, VisibleEnemyView } from '@heroes/shared'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it } from 'vitest'
import {
  createMatchEngine,
  type MatchEngine,
} from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { drawMatch, path } from '../support/match-fixture.js'
import { eventually } from './support/eventually.js'
import { startMatch, type TestClient } from './support/test-client.js'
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
