import type { PublicRoomState } from '@heroes/shared'
import { expect, it } from 'vitest'
import {
  displayBalance,
  displayMatchSettings,
  matchDisplayBalance,
} from './display-balance.js'

it('takes the values of the match, not the defaults', () => {
  const room: PublicRoomState = {
    phase: 'active',
    playerCount: 2,
    seats: [],
    settingsRevision: 0,
    settings: {
      ...displayMatchSettings.defaults,
      turnLimit: 25,
      turnsPerWeek: 3,
      movementPerTurn: 12,
      dailyIncome: { gold: 9, wood: 0 },
    },
  }

  expect(matchDisplayBalance(room)).toMatchObject({
    turnLimit: 25,
    turnsPerWeek: 3,
    movementPerTurn: 12,
    dailyIncome: { gold: 9, wood: 0 },
  })
  expect(matchDisplayBalance(null)).toBe(displayBalance)
})
