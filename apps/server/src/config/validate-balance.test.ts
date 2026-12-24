import { describe, expect, it } from 'vitest'
import { defaultBalance, type BalanceConfig } from './balance.js'
import { validateBalance } from './validate-balance.js'

function changed(change: (balance: BalanceConfig) => void): BalanceConfig {
  const balance = structuredClone(defaultBalance)
  change(balance)
  return balance
}

describe('validateBalance', () => {
  it('accepts the approved values', () => {
    expect(validateBalance(defaultBalance)).toBe(defaultBalance)
  })

  it.each<[string, (balance: BalanceConfig) => void, RegExp]>([
    ['zero turns', (b) => (b.turnLimit = 0), /turnLimit/],
    ['fractional movement', (b) => (b.movementPerTurn = 1.5), /movement/],
    ['not a number', (b) => (b.stepIntervalMs = Number.NaN), /stepInterval/],
    ['negative income', (b) => (b.dailyIncome.gold = -1), /dailyIncome.gold/],
    ['a missing unit type', (b) => delete b.units.knight, /3 types/],
    [
      'an unknown unit in an army',
      (b) => (b.startingHeroArmy.dragon = 1),
      /unknown unit "dragon"/,
    ],
    [
      'a winner that can lose everything',
      (b) => (b.combat.winnerLossPercent = 100),
      /winnerLossPercent/,
    ],
    [
      'a starting pool above its cap',
      (b) => (b.recruitPoolWeeks.starting = 3),
      /recruitPoolWeeks.starting/,
    ],
    [
      'a reversed range',
      (b) => (b.map.camps.guardStrength = { minimum: 9, maximum: 6 }),
      /guardStrength.maximum/,
    ],
    ['an odd object count', (b) => (b.map.items.count = 3), /items.count/],
    ['overlapping corners', (b) => (b.map.townCornerSize = 11), /townCorner/],
  ])('rejects %s', (_name, change, message) => {
    expect(() => validateBalance(changed(change))).toThrow(message)
  })

  it('reports every problem at once', () => {
    const balance = changed((b) => {
      b.turnLimit = 0
      b.visionRadius = 0
    })
    expect(() => validateBalance(balance)).toThrow(/turnLimit[^]*visionRadius/)
  })
})
