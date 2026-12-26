import { afterEach, beforeEach, expect, it } from 'vitest'
import { eventually } from './support/eventually.js'
import { joinGame, type TestClient } from './support/test-client.js'
import { startTestServer, type TestServer } from './support/test-server.js'

let server: TestServer

beforeEach(async () => {
  server = await startTestServer()
})

afterEach(async () => {
  await server.stop()
})

const settingsOf = (client: TestClient) =>
  JSON.parse(client.room.state.settings)

const readiness = (client: TestClient) =>
  Array.from(client.room.state.seats, (seat) => seat.ready)

function ready(client: TestClient, settingsRevision: number): string {
  return client.send({ type: 'lobby.ready', ready: true, settingsRevision })
}

it('shows both players the same settings and starts only on those', async () => {
  const first = await joinGame(server.port)
  const second = await joinGame(server.port)
  ready(first, 0)
  await eventually('the first is ready', () => readiness(second)[0] === true)

  second.send({ type: 'lobby.configure', changes: { turnLimit: 25 } })
  await eventually('both see the change', () =>
    [first, second].every((client) => client.room.state.settingsRevision === 1),
  )
  expect(settingsOf(first).turnLimit).toBe(25)
  expect(settingsOf(second)).toEqual(settingsOf(first))
  expect(readiness(first)).toEqual([false, false])

  const stale = ready(second, 0)
  await eventually(
    'the unseen settings are refused',
    () => second.rejections(stale).length > 0,
  )
  expect(second.rejections(stale)).toEqual(['STALE_STATE'])

  first.send({ type: 'lobby.resetSettings' })
  await eventually(
    'both see the defaults',
    () => second.room.state.settingsRevision === 2,
  )
  expect(settingsOf(second).turnLimit).toBe(15)

  ready(first, 2)
  ready(second, 2)
  await eventually(
    'the match starts',
    () => first.view !== undefined && second.view !== undefined,
  )
})
