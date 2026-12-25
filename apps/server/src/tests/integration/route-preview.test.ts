import type { RoutePreviewMessage } from '@heroes/shared'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it } from 'vitest'
import {
  createMatchEngine,
  type MatchEngine,
} from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { drawMatch } from '../support/match-fixture.js'
import { eventually } from './support/eventually.js'
import { startMatch } from './support/test-client.js'
import { startServerWith, type TestServer } from './support/test-server.js'

let server: TestServer<MatchEngine>
afterEach(() => server.stop())

const realEngine = createMatchEngine({
  balance: defaultBalance,
  createId: randomUUID,
  createSeed: () => 7,
})

function previewsOf(messages: { type: string }[]): RoutePreviewMessage[] {
  return messages.filter(
    (message): message is RoutePreviewMessage =>
      message.type === 'route.preview',
  )
}

it('answers a route preview to the requester only, and changes no view', async () => {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      drawMatch({
        map: ['A.....', '......', '......', '......', '......', '.....B'],
        heroes: { a1: [2, 2], b1: [5, 5] },
        playerIds,
      }),
  })
  const [first, second] = await startMatch(server.port)
  const heroId = first.ownPlayer.heroes[0]?.id
  if (heroId === undefined) throw new Error('The first player has no hero')
  const viewBefore = JSON.stringify(first.view)

  const requestId = first.send({
    type: 'hero.previewRoute',
    heroId,
    target: { x: 4, y: 2 },
  })
  await eventually('the requester gets the route', () =>
    previewsOf(first.messages).some(
      (message) => message.requestId === requestId,
    ),
  )
  const answer = previewsOf(first.messages).find(
    (message) => message.requestId === requestId,
  )
  expect(answer).toMatchObject({
    type: 'route.preview',
    heroId,
    target: { x: 4, y: 2 },
    totalCost: 2,
  })
  expect(answer?.path.at(-1)).toEqual({ x: 4, y: 2 })

  await delay(50)
  expect(previewsOf(second.messages)).toEqual([])
  expect(JSON.stringify(first.view)).toBe(viewBefore)
})

it('refuses an unreachable route preview with a rejection and no route', async () => {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      drawMatch({
        map: ['A.....', '......', '......', '......', '......', '.....B'],
        heroes: { a1: [2, 2], b1: [5, 5] },
        playerIds,
      }),
  })
  const [first] = await startMatch(server.port)
  const heroId = first.ownPlayer.heroes[0]?.id
  if (heroId === undefined) throw new Error('The first player has no hero')

  const requestId = first.send({
    type: 'hero.previewRoute',
    heroId,
    target: { x: 40, y: 40 },
  })
  await eventually(
    'the refusal arrives',
    () => first.rejections(requestId).length > 0,
  )
  expect(previewsOf(first.messages)).toEqual([])
})
