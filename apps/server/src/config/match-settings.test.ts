import type { MatchSettings } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { defaultBalance, type BalanceConfig } from './balance.js'
import {
  applyMatchSettings,
  checkDefaultMatchSettings,
  defaultMatchSettings,
  isAllowedResourceAmount,
  isAllowedSetting,
} from './match-settings.js'

const balanceWith = (changes: Partial<BalanceConfig>): BalanceConfig => ({
  ...structuredClone(defaultBalance),
  ...changes,
})

describe('defaultMatchSettings', () => {
  it('takes the values from the balance', () => {
    expect(defaultMatchSettings(defaultBalance)).toEqual({
      turnLimit: 15,
      mapSize: 20,
      artifacts: 8,
      obstaclePercent: 30,
      resourcePiles: 'normal',
      guardedObjects: 'normal',
      guardStrength: 'normal',
      movementPerTurn: 8,
      visionRadius: 4,
      turnsPerWeek: 5,
      startingResources: { gold: 20, wood: 10 },
      dailyIncome: { gold: 5, wood: 2 },
    })
  })

  it('follows a changed balance without sharing its objects', () => {
    const balance = balanceWith({ turnLimit: 30 })
    const settings = defaultMatchSettings(balance)
    expect(settings.turnLimit).toBe(30)
    expect(settings.startingResources).not.toBe(balance.startingResources)
    expect(settings.dailyIncome).not.toBe(balance.dailyIncome)
  })
})

describe('checkDefaultMatchSettings', () => {
  it('accepts the approved balance', () => {
    expect(() => checkDefaultMatchSettings(defaultBalance)).not.toThrow()
  })

  it.each<[Partial<BalanceConfig>, string]>([
    [{ turnLimit: 4 }, 'turnLimit'],
    [{ turnLimit: 61 }, 'turnLimit'],
    [{ movementPerTurn: 8.5 }, 'movementPerTurn'],
    [{ visionRadius: 1 }, 'visionRadius'],
    [{ turnsPerWeek: 11 }, 'turnsPerWeek'],
    [{ startingResources: { gold: 101, wood: 10 } }, 'startingResources.gold'],
    [{ dailyIncome: { gold: 5, wood: 21 } }, 'dailyIncome.wood'],
  ])('fails for the default %j outside its limits', (changes, field) => {
    expect(() => checkDefaultMatchSettings(balanceWith(changes))).toThrow(field)
  })

  it('lists every value outside its limits', () => {
    expect(() =>
      checkDefaultMatchSettings(balanceWith({ turnLimit: 4, visionRadius: 9 })),
    ).toThrow(/turnLimit[\s\S]*visionRadius/)
  })
})

describe('applyMatchSettings', () => {
  it('leaves the balance values unchanged for default settings', () => {
    const balance = structuredClone(defaultBalance)
    expect(applyMatchSettings(balance, defaultMatchSettings(balance))).toEqual(
      defaultBalance,
    )
    expect(balance).toEqual(defaultBalance)
  })
})

describe('turn limit and map size', () => {
  it('reach the balance of the match without changing the input', () => {
    const balance = structuredClone(defaultBalance)
    const match = applyMatchSettings(balance, {
      ...defaultMatchSettings(balance),
      turnLimit: 25,
      mapSize: 28,
    })

    expect(match.turnLimit).toBe(25)
    expect(match.map).toEqual({ ...defaultBalance.map, size: 28 })
    expect(balance).toEqual(defaultBalance)
  })

  it.each([
    ['turnLimit', 5],
    ['turnLimit', 60],
    ['mapSize', 20],
    ['mapSize', 32],
  ] as const)('allows %s %i', (field, value) => {
    expect(isAllowedSetting(field, value)).toBe(true)
  })

  it.each([
    ['turnLimit', 4],
    ['turnLimit', 61],
    ['turnLimit', 15.5],
    ['turnLimit', '15'],
    ['mapSize', 19],
    ['mapSize', 33],
    ['mapSize', null],
  ] as const)('refuses %s %j', (field, value) => {
    expect(isAllowedSetting(field, value)).toBe(false)
  })
})

describe('map settings', () => {
  const apply = (changes: Partial<MatchSettings>) =>
    applyMatchSettings(defaultBalance, {
      ...defaultMatchSettings(defaultBalance),
      ...changes,
    }).map

  it('passes the object levels, artifacts and obstacle share on to the map', () => {
    const map = apply({
      resourcePiles: 'high',
      guardedObjects: 'low',
      artifacts: 12,
      obstaclePercent: 35,
    })

    expect(map.objectLevels).toEqual({
      resourcePiles: 'high',
      guardedObjects: 'low',
    })
    expect(map.artifacts).toEqual({
      ...defaultBalance.map.artifacts,
      perNeutralZone: 6,
    })
    expect(map.obstaclePercent).toBe(35)
  })

  // 75% and 150%, rounded to the nearest whole number; a half rounds up.
  it.each([
    ['weak', [17, 21], [5, 8], [6, 9], [9, 15], [6, 3], [4, 2]],
    ['strong', [33, 42], [9, 15], [12, 18], [18, 30], [12, 6], [8, 5]],
  ] as const)(
    'scales every guard and guard reward when %s',
    (guardStrength, passage, camp, start, neutral, reward, units) => {
      const range = ([minimum, maximum]: readonly [number, number]) => ({
        minimum,
        maximum,
      })
      const map = apply({ guardStrength })

      expect(map.passageGuardStrength).toEqual(range(passage))
      expect(map.camps.guardStrength).toEqual(range(camp))
      expect(map.zones['start-a'].neutralGroupStrength).toEqual(range(start))
      expect(map.zones['start-b'].neutralGroupStrength).toEqual(range(start))
      expect(map.zones['neutral-1'].neutralGroupStrength).toEqual(
        range(neutral),
      )
      expect(map.zones['neutral-2'].neutralGroupStrength).toEqual(
        range(neutral),
      )
      expect(map.neutralGroups.reward).toEqual({
        gold: reward[0],
        wood: reward[1],
      })
      expect(map.camps.rewards).toEqual([
        { militia: units[0] },
        { archer: units[1] },
      ])
      expect(map.goldPiles).toEqual(defaultBalance.map.goldPiles)
      expect(map.woodPiles).toEqual(defaultBalance.map.woodPiles)
    },
  )

  it('never scales a guard below 1, and keeps a zero reward at zero', () => {
    const balance = structuredClone(defaultBalance)
    balance.map.camps.guardStrength = { minimum: 1, maximum: 1 }
    balance.map.neutralGroups.reward = { gold: 8, wood: 0 }
    const { map } = applyMatchSettings(balance, {
      ...defaultMatchSettings(balance),
      guardStrength: 'weak',
    })

    expect(map.camps.guardStrength).toEqual({ minimum: 1, maximum: 1 })
    expect(map.neutralGroups.reward).toEqual({ gold: 6, wood: 0 })
  })

  it.each([
    ['artifacts', 0],
    ['artifacts', 12],
    ['obstaclePercent', 25],
    ['resourcePiles', 'low'],
    ['guardedObjects', 'high'],
    ['guardStrength', 'weak'],
  ] as const)('allows %s %j', (field, value) => {
    expect(isAllowedSetting(field, value)).toBe(true)
  })

  it.each([
    ['artifacts', 3],
    ['artifacts', 14],
    ['obstaclePercent', 36],
    ['resourcePiles', 'strong'],
    ['guardedObjects', 1],
    ['guardStrength', 'high'],
  ] as const)('refuses %s %j', (field, value) => {
    expect(isAllowedSetting(field, value)).toBe(false)
  })
})

describe('game rule settings', () => {
  const changes = {
    movementPerTurn: 12,
    visionRadius: 6,
    turnsPerWeek: 3,
    startingResources: { gold: 50, wood: 0 },
    dailyIncome: { gold: 0, wood: 9 },
  }

  it('reach the balance of the match as copies, without changing the inputs', () => {
    const balance = structuredClone(defaultBalance)
    const settings = { ...defaultMatchSettings(balance), ...changes }
    const match = applyMatchSettings(balance, settings)

    expect(match).toMatchObject(changes)
    expect(match.startingResources).not.toBe(settings.startingResources)
    expect(match.dailyIncome).not.toBe(settings.dailyIncome)
    expect(balance).toEqual(defaultBalance)
  })

  it.each([
    ['movementPerTurn', 4, 20],
    ['visionRadius', 2, 8],
    ['turnsPerWeek', 2, 10],
  ] as const)('allows %s from %i to %i only', (field, minimum, maximum) => {
    expect(isAllowedSetting(field, minimum)).toBe(true)
    expect(isAllowedSetting(field, maximum)).toBe(true)
    expect(isAllowedSetting(field, minimum - 1)).toBe(false)
    expect(isAllowedSetting(field, maximum + 1)).toBe(false)
  })

  it.each([
    ['startingResources', 'gold', 100],
    ['startingResources', 'wood', 100],
    ['dailyIncome', 'gold', 20],
    ['dailyIncome', 'wood', 20],
  ] as const)('allows %s %s from 0 to %i only', (field, type, maximum) => {
    expect(isAllowedResourceAmount(field, type, 0)).toBe(true)
    expect(isAllowedResourceAmount(field, type, maximum)).toBe(true)
    for (const value of [-1, maximum + 1, 1.5, '1', null]) {
      expect(isAllowedResourceAmount(field, type, value)).toBe(false)
    }
  })
})
