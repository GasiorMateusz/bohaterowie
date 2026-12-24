import { expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { ManualClock } from '../../kernel/index.js'
import { createRecordingLog } from '../../tests/support/recording-log.js'
import { createMatchEngine, GameSession } from './index.js'

it('recruits only once for a repeated request', () => {
  let ids = 0
  const createId = () => `id-${++ids}`
  const game = new GameSession({
    balance: defaultBalance,
    clock: new ManualClock(),
    engine: createMatchEngine({
      balance: defaultBalance,
      createId,
      createSeed: () => 1,
    }),
    log: createRecordingLog(),
    createPlayerId: createId,
    createResumeToken: createId,
  })
  for (const connectionId of ['a', 'b']) game.admit(connectionId, {})
  for (const connectionId of ['a', 'b']) {
    game.receive(connectionId, {
      requestId: 'ready',
      expectedViewVersion: 0,
      command: { type: 'lobby.ready', ready: true },
    })
  }

  const ownPlayer = () => JSON.parse(game.viewOf(0)?.ownPlayer ?? 'null')
  const request = {
    requestId: 'recruit',
    expectedViewVersion: 1,
    command: {
      type: 'town.recruit',
      townId: ownPlayer().town.id,
      unitTypeId: 'militia',
      count: 2,
    },
  }
  expect(game.receive('a', request)).toEqual([])
  expect(game.receive('a', request)).toEqual([])
  expect(ownPlayer()).toMatchObject({
    resources: { gold: 16 },
    town: { availableRecruits: { militia: 6 } },
  })
  expect(game.viewOf(0)?.viewVersion).toBe(2)
})
