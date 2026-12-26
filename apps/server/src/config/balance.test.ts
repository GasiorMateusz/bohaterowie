import { describe, expect, it } from 'vitest'
import { defaultBalance } from './balance.js'

/*
 * The values that the project owner approved in section 1.2 of
 * docs/08_execution_plan.md, written out again on purpose: a changed value has
 * to be changed here as well, and so cannot slip in unnoticed.
 */
describe('defaultBalance', () => {
  it('has the approved turn, movement, and session values', () => {
    expect(defaultBalance).toMatchObject({
      turnLimit: 15,
      turnsPerWeek: 5,
      movementPerTurn: 8,
      stepIntervalMs: 250,
      visionRadius: 4,
      reconnectWindowMs: 60_000,
    })
  })

  it('has the approved economy, units, and heroes', () => {
    expect(defaultBalance).toMatchObject({
      startingResources: { gold: 20, wood: 10 },
      dailyIncome: { gold: 5, wood: 2 },
      recruitPoolWeeks: { maximum: 2 },
      heroPrice: { gold: 15, wood: 0 },
      activeHeroLimit: 2,
      inventoryLimit: 3,
    })
    expect(defaultBalance.startingHeroArmy).toEqual({ militia: 10, archer: 3 })
    expect(defaultBalance.startingGarrison).toEqual({ militia: 5, archer: 2 })
    expect(defaultBalance.units).toEqual({
      militia: {
        strength: 1,
        cost: { gold: 2, wood: 0 },
        battle: {
          attackType: 'melee',
          initiative: 1,
          health: 10,
          damageStrength: 2,
          defense: 1,
          speed: 3,
        },
      },
      archer: {
        strength: 2,
        cost: { gold: 4, wood: 1 },
        battle: {
          attackType: 'ranged',
          initiative: 2,
          health: 8,
          damageStrength: 3,
          defense: 1,
          speed: 2,
          range: 4,
        },
      },
      knight: {
        strength: 5,
        cost: { gold: 10, wood: 2 },
        battle: {
          attackType: 'melee',
          initiative: 4,
          health: 30,
          damageStrength: 8,
          defense: 4,
          speed: 4,
        },
      },
    })
    expect(defaultBalance.battle).toEqual({
      battlefieldSize: 8,
      obstaclePercent: 15,
      defendBonus: 1,
      missPercent: 10,
      criticalPercent: 10,
      criticalDamagePercent: 150,
      roundLimit: 30,
      maxGenerationAttempts: 50,
    })
  })

  it('has the approved buildings', () => {
    const level = (gold: number, wood: number, weeklyGrowth: number) => ({
      cost: { gold, wood },
      weeklyGrowth,
    })
    expect(defaultBalance.buildings).toEqual({
      townhall: [
        { cost: { gold: 5, wood: 0 }, dailyGold: 1 },
        { cost: { gold: 7, wood: 0 }, dailyGold: 2 },
        { cost: { gold: 9, wood: 0 }, dailyGold: 3 },
      ],
      units: {
        militia: [level(6, 3, 8), level(10, 5, 12)],
        archer: [level(8, 5, 5), level(12, 8, 8)],
        knight: [level(14, 8, 2), level(20, 12, 3)],
      },
    })
  })

  it('has the approved combat losses', () => {
    expect(defaultBalance.combat).toEqual({
      winnerLossPercent: 80,
      drawLossPercent: 50,
    })
  })

  it('has the approved map', () => {
    expect(defaultBalance.map).toEqual({
      size: 20,
      obstaclePercent: 30,
      townCornerSize: 5,
      maxSeeds: 100,
      biomes: {
        grassland: { movementCost: 1 },
        forest: { movementCost: 1 },
        swamp: { movementCost: 2 },
      },
      passageMovementCost: 1,
      zones: {
        'start-a': {
          relativeSize: 1,
          biome: 'grassland',
          neutralGroupStrength: { minimum: 8, maximum: 12 },
        },
        'neutral-1': {
          relativeSize: 1,
          biome: 'forest',
          neutralGroupStrength: { minimum: 12, maximum: 20 },
        },
        'start-b': {
          relativeSize: 1,
          biome: 'grassland',
          neutralGroupStrength: { minimum: 8, maximum: 12 },
        },
        'neutral-2': {
          relativeSize: 1,
          biome: 'swamp',
          neutralGroupStrength: { minimum: 12, maximum: 20 },
        },
      },
      passageGuardStrength: { minimum: 22, maximum: 28 },
      goldPiles: { amount: { minimum: 5, maximum: 10 } },
      woodPiles: { amount: { minimum: 3, maximum: 6 } },
      camps: {
        guardStrength: { minimum: 6, maximum: 10 },
        rewards: [{ militia: 5 }, { archer: 3 }],
      },
      neutralGroups: {
        reward: { gold: 8, wood: 4 },
      },
    })
  })
})
