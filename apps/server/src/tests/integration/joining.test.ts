import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  startGameServer,
  type GameServer,
} from '../../transport/colyseus/game-server.js'
import { eventually } from './support/eventually.js'
import { joinGame } from './support/test-client.js'

describe('joining the game room', () => {
  let server: GameServer

  beforeEach(async () => {
    server = await startGameServer({
      host: '127.0.0.1',
      port: 0,
      handleSignals: false,
    })
  })

  afterEach(() => server.stop())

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
    expect(first.stateFrames().length).toBeGreaterThan(0)
  })
})
