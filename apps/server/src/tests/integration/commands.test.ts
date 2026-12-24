import type { ClientCommand } from '@heroes/shared'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { secretOf, startingGold } from '../support/fake-engine.js'
import { eventually } from './support/eventually.js'
import { startMatch, type TestClient } from './support/test-client.js'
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

const spend = (count: number): ClientCommand => ({
  type: 'town.recruit',
  townId: 't',
  unitTypeId: 'archer',
  count,
})

function goldOf(client: TestClient): number {
  return client.ownPlayer.resources.gold
}

async function untilDecided(count: number): Promise<void> {
  const { commands } = server.log
  await eventually(
    `${count} commands are decided`,
    () => commands.filter(({ turn }) => turn !== null).length === count,
  )
}

describe('repeated requests', () => {
  it('has no second effect and stays silent', async () => {
    first.send(spend(10), 'r')
    first.send(spend(10), 'r')
    await untilDecided(2)
    first.send(spend(1))
    await eventually(
      'the third command is visible',
      () => goldOf(first) === startingGold - 11,
    )
    expect(first.messages).toEqual([])
  })

  it('sends a rejection again', async () => {
    first.send(spend(startingGold + 1), 'r')
    first.send(spend(startingGold + 1), 'r')
    await eventually(
      'both rejections arrive',
      () => first.rejections('r').length === 2,
    )
    expect(first.messages[1]).toEqual(first.messages[0])
  })

  it('refuses another command under the same id', async () => {
    first.send(spend(10), 'r')
    first.send(spend(11), 'r')
    await eventually(
      'the second command is refused',
      () => first.rejections('r')[0] === 'REQUEST_ID_REUSED',
    )
    expect(goldOf(first)).toBe(startingGold - 10)
  })

  it('does not relate the ids of the two players', async () => {
    first.send(spend(10), 'r')
    second.send(spend(20), 'r')
    await eventually(
      'both commands take effect',
      () =>
        goldOf(first) === startingGold - 10 &&
        goldOf(second) === startingGold - 20,
    )
    expect([...first.messages, ...second.messages]).toEqual([])
  })
})

describe('private data', () => {
  it('sends nothing at all to a player who can see no change', async () => {
    await delay(60)
    const frames = second.frames.length
    const { stateChanges } = second

    const sentAt = performance.now()
    first.send(spend(10))
    await eventually(
      'the sender sees the change',
      () => goldOf(first) === startingGold - 10,
    )
    expect(performance.now() - sentAt).toBeLessThan(500)

    first.send({ type: 'hero.move', heroId: 'h', path: [{ x: 1, y: 1 }] })
    await untilDecided(2)
    server.clock.advance(250)
    await eventually(
      'the step reaches its owner',
      () => first.ownPlayer.resources.wood === 1,
    )
    await delay(60)
    expect(second.frames.length - frames).toBe(0)
    expect(second.stateChanges - stateChanges).toBe(0)

    const secret = secretOf(first.ownPlayer.id)
    expect(first.hasReceived(secret)).toBe(true)
    expect(second.hasReceived(secret)).toBe(false)
    expect(second.hasReceived(first.ownPlayer.id)).toBe(false)
  })

  it('sends only the changed tiles', async () => {
    await delay(60)
    const frames = first.frames.length
    first.send({ type: 'hero.move', heroId: 'h', path: [{ x: 1, y: 1 }] })
    await untilDecided(1)
    server.clock.advance(250)
    await eventually(
      'the step reaches its owner',
      () => first.ownPlayer.resources.wood === 1,
    )
    const bytes = first.frames
      .slice(frames)
      .reduce((sum, frame) => sum + frame.length, 0)
    expect(bytes).toBeLessThan(1_000)
    expect(JSON.parse(first.view?.tiles?.[1] ?? '')).toMatchObject({
      coord: { x: 1, y: 0 },
      terrain: `${secretOf(first.ownPlayer.id)}-tile`,
    })
  })
})

describe('unexpected input', () => {
  it('rejects malformed commands and ignores unknown messages', async () => {
    first.room.send('command', { requestId: 'bad', command: { type: 'x' } })
    first.room.send('command', 'nonsense')
    first.room.send('command')
    first.room.send('constructor', { a: 1 })
    first.room.send('unknown', { a: 1 })
    first.room.send(7, null)
    await eventually(
      'three rejections arrive',
      () => first.messages.length === 3,
    )
    expect(first.rejections('bad')).toEqual(['INVALID_REQUEST'])
    expect(first.rejections('')).toEqual(['INVALID_REQUEST', 'INVALID_REQUEST'])

    first.send(spend(1))
    await eventually(
      'the connection still works',
      () => goldOf(first) === startingGold - 1,
    )
  })

  it('accepts a route of the maximum length', async () => {
    const path = Array.from({ length: 400 }, (_, x) => ({ x: x % 20, y: 19 }))
    first.send({ type: 'hero.move', heroId: 'h', path })
    await untilDecided(1)
    expect(server.log.commands.at(-1)?.decision).toBe('ACCEPTED')
  })

  it('hides the reason of an unexpected error', async () => {
    const id = first.send({ type: 'hero.buyBack', townId: 't', heroId: 'h' })
    await eventually(
      'the sender gets an error',
      () => first.rejections(id)[0] === 'INTERNAL_ERROR',
    )
    expect(first.hasReceived('internal detail')).toBe(false)
    expect(second.messages).toEqual([])
    expect(server.log.failures).toHaveLength(1)
  })

  it('disconnects a client that floods the server but keeps its seat', async () => {
    for (let index = 0; index < 100; index += 1) first.send(spend(1))
    await eventually(
      'the client is disconnected',
      () => second.room.state.seats[0]?.connected === false,
    )
    expect(second.room.state.phase).toBe('active')
    expect(server.log.commands.length).toBeLessThan(50)
  })
})
