import { describe, expect, it } from 'vitest'
import { defaultBalance, type BalanceConfig } from './balance.js'
import { validateBalance } from './validate-balance.js'

function changed(change: (balance: BalanceConfig) => void): BalanceConfig {
  const balance = structuredClone(defaultBalance)
  change(balance)
  return balance
}

function unitBattle(balance: BalanceConfig, unitTypeId: string) {
  const unit = balance.units[unitTypeId]
  if (!unit) throw new Error(`no unit ${unitTypeId} in the test balance`)
  return unit.battle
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
    [
      'an initiative above 5',
      (b) => (unitBattle(b, 'knight').initiative = 6),
      /knight.battle.initiative/,
    ],
    [
      'zero health',
      (b) => (unitBattle(b, 'militia').health = 0),
      /militia.battle.health/,
    ],
    [
      'negative defense',
      (b) => (unitBattle(b, 'militia').defense = -1),
      /militia.battle.defense/,
    ],
    [
      'zero speed',
      (b) => (unitBattle(b, 'militia').speed = 0),
      /militia.battle.speed/,
    ],
    [
      'a ranged unit without a range',
      (b) => {
        const archer = unitBattle(b, 'archer')
        if (archer.attackType === 'ranged') archer.range = 0
      },
      /archer.battle.range/,
    ],
    [
      'a battlefield smaller than the unit types',
      (b) => (b.battle.battlefieldSize = 2),
      /battlefieldSize/,
    ],
    [
      'an obstacle share of 100 percent',
      (b) => (b.battle.obstaclePercent = 100),
      /battle.obstaclePercent/,
    ],
    [
      'an attack type that is neither melee nor ranged',
      (b) => Object.assign(unitBattle(b, 'militia'), { attackType: 'siege' }),
      /attackType must be 'melee' or 'ranged'/,
    ],
    [
      'a negative defend bonus',
      (b) => (b.battle.defendBonus = -1),
      /battle.defendBonus/,
    ],
    [
      'miss and critical above 100 percent together',
      (b) => {
        b.battle.missPercent = 60
        b.battle.criticalPercent = 50
      },
      /missPercent \+ battle.criticalPercent/,
    ],
    [
      'a critical damage below 100 percent',
      (b) => (b.battle.criticalDamagePercent = 99),
      /criticalDamagePercent/,
    ],
    [
      'a zero round limit',
      (b) => (b.battle.roundLimit = 0),
      /battle.roundLimit/,
    ],
    [
      'zero generation attempts',
      (b) => (b.battle.maxGenerationAttempts = 0),
      /maxGenerationAttempts/,
    ],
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
