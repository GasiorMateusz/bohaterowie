import type { Coord, Hero } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  activateHero,
  createArmy,
  createHero,
  defeatHero,
} from '../heroes/index.js'
import {
  build,
  createTown,
  townhallGold,
  growRecruits,
  hireHero,
  recruit,
  type BuildingRules,
  type HireRules,
  type UnitCatalog,
} from './index.js'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const units: UnitCatalog = deepFreeze({
  militia: { cost: { gold: 2, wood: 0 } },
  archer: { cost: { gold: 4, wood: 1 } },
})

const emptyTown = deepFreeze(
  createTown({
    id: 'town-1',
    ownerId: 'player-1',
    position: { x: 2, y: 3 },
    garrison: createArmy({ militia: 5 }),
    unitTypeIds: Object.keys(units),
  }),
)

/** A town with both unit buildings and one week of growth in the pool. */
const town = deepFreeze({
  ...emptyTown,
  buildings: { townhall: 0, militia: 1, archer: 1 },
  weeklyGrowth: { militia: 8, archer: 5 },
  availableRecruits: { militia: 8, archer: 5 },
})

describe('createTown', () => {
  it('starts without buildings, growth, or recruits', () => {
    expect(emptyTown).toEqual({
      id: 'town-1',
      ownerId: 'player-1',
      position: { x: 2, y: 3 },
      garrison: createArmy({ militia: 5 }),
      buildings: { townhall: 0, militia: 0, archer: 0 },
      weeklyGrowth: { militia: 0, archer: 0 },
      availableRecruits: { militia: 0, archer: 0 },
      builtToday: false,
    })
    expect(growRecruits(emptyTown, 2)).toEqual(emptyTown)
  })
})

describe('growRecruits', () => {
  it('adds one week and stops each unit at the maximum', () => {
    const partlyUsed = deepFreeze({
      ...town,
      availableRecruits: { militia: 3, archer: 7 },
    })
    const grown = deepFreeze(growRecruits(partlyUsed, 2))
    expect(grown).toEqual({
      ...town,
      availableRecruits: { militia: 11, archer: 10 },
    })
    expect(growRecruits(grown, 2).availableRecruits).toEqual({
      militia: 16,
      archer: 10,
    })
  })
})

describe('recruit', () => {
  const rich = deepFreeze({ gold: 100, wood: 100 })

  it('buys the whole pool and adds a new garrison stack', () => {
    const order = { unitTypeId: 'archer', count: 5 }
    expect(recruit(town, { gold: 20, wood: 5 }, order, units)).toEqual({
      ok: true,
      value: {
        town: {
          ...town,
          garrison: createArmy({ militia: 5, archer: 5 }),
          availableRecruits: { militia: 8, archer: 0 },
        },
        resources: { gold: 0, wood: 0 },
      },
    })
  })

  it('merges units into an existing garrison stack', () => {
    const order = { unitTypeId: 'militia', count: 3 }
    expect(recruit(town, rich, order, units)).toEqual({
      ok: true,
      value: {
        town: {
          ...town,
          garrison: createArmy({ militia: 8 }),
          availableRecruits: { militia: 5, archer: 5 },
        },
        resources: { gold: 94, wood: 100 },
      },
    })
  })

  it.each([
    ['more than the pool', 'militia', 9],
    ['an unknown unit', 'dragon', 1],
    ['an inherited property', 'constructor', 1],
    ['the prototype', '__proto__', 1],
    ['a zero count', 'militia', 0],
    ['a negative count', 'militia', -1],
    ['a fractional count', 'militia', 1.5],
    ['a count that is not a number', 'militia', Number.NaN],
    ['an unsafe count', 'militia', 2 ** 53],
  ])('rejects %s', (_case, unitTypeId, count) => {
    expect(recruit(town, rich, { unitTypeId, count }, units)).toMatchObject({
      ok: false,
      violation: { code: 'ILLEGAL_ACTION' },
    })
  })

  it.each([
    { gold: 19, wood: 5 },
    { gold: 20, wood: 4 },
  ])('rejects an order that $gold Gold and $wood Wood cannot pay', (poor) => {
    const order = { unitTypeId: 'archer', count: 5 }
    expect(recruit(town, deepFreeze(poor), order, units)).toMatchObject({
      ok: false,
      violation: { code: 'INSUFFICIENT_RESOURCES' },
    })
  })
})

describe('hireHero', () => {
  const rules: HireRules = deepFreeze({
    price: { gold: 15, wood: 1 },
    activeHeroLimit: 2,
    movementPerTurn: 8,
  })
  const enough = deepFreeze({ gold: 15, wood: 1 })
  const tooLittle = deepFreeze({ gold: 14, wood: 1 })

  function activeHero(id: string, position: Coord): Hero {
    return activateHero(
      { ...createHero(id, 'player-1'), army: createArmy({ militia: 1 }) },
      position,
      8,
    )
  }

  const away = activeHero('hero-1', { x: 2, y: 4 })
  const inTown = activeHero('hero-1', { x: 2, y: 3 })
  const available = createHero('hero-2', 'player-1')
  const { hero: defeated } = defeatHero(activeHero('hero-2', { x: 9, y: 9 }))

  it.each([
    ['an available', available],
    ['a defeated', defeated],
  ])('puts %s hero on the town tile for the same price', (_status, hero) => {
    const ownHeroes = deepFreeze([away, hero])
    expect(hireHero(town, ownHeroes, 'hero-2', enough, rules)).toEqual({
      ok: true,
      value: {
        hero: {
          id: 'hero-2',
          ownerId: 'player-1',
          status: 'active',
          position: { x: 2, y: 3 },
          movementRemaining: 8,
          army: { stacks: [] },
          inventory: [],
          equipment: {},
          activePath: null,
          experience: 0,
          level: 1,
          statPoints: 0,
          damageBonus: 0,
          defenseBonus: 0,
        },
        resources: { gold: 0, wood: 0 },
      },
    })
  })

  // Each case also breaks every later rule that it can, to fix the check order.
  it.each([
    {
      name: 'a hero of someone else before the hero limit',
      heroes: [inTown, activeHero('hero-2', { x: 5, y: 5 })],
      heroId: 'enemy-hero',
      code: 'ILLEGAL_ACTION',
    },
    {
      name: 'the hero limit before an active hero',
      heroes: [inTown, activeHero('hero-2', { x: 5, y: 5 })],
      heroId: 'hero-2',
      code: 'HERO_LIMIT',
    },
    {
      name: 'an active hero before an occupied town',
      heroes: [inTown, available],
      heroId: 'hero-1',
      code: 'ILLEGAL_ACTION',
    },
    {
      name: 'an occupied town before the price',
      heroes: [inTown, available],
      heroId: 'hero-2',
      code: 'TOWN_OCCUPIED',
    },
    {
      name: 'a price that the player cannot pay',
      heroes: [away, available],
      heroId: 'hero-2',
      code: 'INSUFFICIENT_RESOURCES',
    },
  ])('rejects $name', ({ heroes, heroId, code }) => {
    expect(
      hireHero(town, deepFreeze(heroes), heroId, tooLittle, rules),
    ).toMatchObject({ ok: false, violation: { code } })
  })
})

describe('build', () => {
  const rules: BuildingRules = deepFreeze({
    townhall: [],
    units: {
      militia: [
        { cost: { gold: 6, wood: 3 }, weeklyGrowth: 8 },
        { cost: { gold: 10, wood: 5 }, weeklyGrowth: 12 },
      ],
      archer: [
        { cost: { gold: 8, wood: 5 }, weeklyGrowth: 5 },
        { cost: { gold: 12, wood: 8 }, weeklyGrowth: 8 },
      ],
    },
  })
  const rich = deepFreeze({ gold: 100, wood: 100 })

  it('pays the price and gives half a week of recruits at once', () => {
    expect(build(emptyTown, { gold: 7, wood: 4 }, 'militia', rules)).toEqual({
      ok: true,
      value: {
        town: {
          ...emptyTown,
          buildings: { townhall: 0, militia: 1, archer: 0 },
          weeklyGrowth: { militia: 8, archer: 0 },
          availableRecruits: { militia: 4, archer: 0 },
          builtToday: true,
        },
        resources: { gold: 1, wood: 1 },
      },
    })
  })

  it('rounds half of an odd growth up', () => {
    const built = build(emptyTown, rich, 'archer', rules)
    expect(built.ok && built.value.town.availableRecruits.archer).toBe(3)
  })

  it('accepts one purchase a day', () => {
    const built = build(emptyTown, rich, 'militia', rules)
    if (!built.ok) throw new Error(built.violation.message)
    const town = deepFreeze(built.value.town)
    expect(build(town, rich, 'archer', rules)).toMatchObject({
      ok: false,
      violation: { code: 'ILLEGAL_ACTION' },
    })
  })

  it.each(['dragon', 'constructor', '__proto__'])(
    'rejects the unknown building %s',
    (buildingId) => {
      expect(build(emptyTown, rich, buildingId, rules)).toMatchObject({
        ok: false,
        violation: { code: 'ILLEGAL_ACTION' },
      })
    },
  )

  it.each([
    { gold: 5, wood: 3 },
    { gold: 6, wood: 2 },
  ])('rejects a price that $gold Gold and $wood Wood cannot pay', (poor) => {
    const result = build(emptyTown, deepFreeze(poor), 'militia', rules)
    expect(result).toMatchObject({
      ok: false,
      violation: { code: 'INSUFFICIENT_RESOURCES' },
    })
  })
})

describe('upgrading a unit building', () => {
  const rules: BuildingRules = deepFreeze({
    townhall: [],
    units: {
      militia: [
        { cost: { gold: 6, wood: 3 }, weeklyGrowth: 8 },
        { cost: { gold: 10, wood: 5 }, weeklyGrowth: 12 },
      ],
    },
  })
  const rich = deepFreeze({ gold: 100, wood: 100 })

  function upgraded() {
    const result = build(town, rich, 'militia', rules)
    if (!result.ok) throw new Error(result.violation.message)
    return result.value
  }

  it('raises the weekly growth and adds no recruits at once', () => {
    const { town: after, resources } = upgraded()
    expect(after.buildings.militia).toBe(2)
    expect(after.weeklyGrowth.militia).toBe(12)
    expect(after.availableRecruits.militia).toBe(8)
    expect(resources).toEqual({ gold: 90, wood: 95 })
  })

  it('fills the pool up to two weeks of the new growth', () => {
    let grown = upgraded().town
    grown = growRecruits(grown, 2)
    expect(grown.availableRecruits.militia).toBe(20)
    expect(growRecruits(grown, 2).availableRecruits.militia).toBe(24)
  })

  it('has no third level', () => {
    const next = deepFreeze({ ...upgraded().town, builtToday: false })
    expect(build(next, rich, 'militia', rules)).toMatchObject({
      ok: false,
      violation: {
        code: 'ILLEGAL_ACTION',
        message: 'This building is at its highest level',
      },
    })
  })

  it('starts at level 1, whatever the player can pay', () => {
    const first = build(emptyTown, rich, 'militia', rules)
    expect(first.ok && first.value.town.buildings.militia).toBe(1)
  })
})

describe('the Townhall', () => {
  const rules: BuildingRules = deepFreeze({
    townhall: [
      { cost: { gold: 5, wood: 0 }, dailyGold: 1 },
      { cost: { gold: 7, wood: 0 }, dailyGold: 2 },
      { cost: { gold: 9, wood: 0 }, dailyGold: 3 },
    ],
    units: {
      militia: [{ cost: { gold: 6, wood: 3 }, weeklyGrowth: 8 }],
    },
  })
  const rich = deepFreeze({ gold: 100, wood: 100 })

  function nextDay(current: typeof emptyTown) {
    const built = build(current, rich, 'townhall', rules)
    if (!built.ok) throw new Error(built.violation.message)
    return deepFreeze({ ...built.value.town, builtToday: false })
  }

  it('has three levels, which change no recruits', () => {
    let current = emptyTown
    const gold = [townhallGold(current, rules)]
    for (let level = 1; level <= 3; level += 1) {
      current = nextDay(current)
      gold.push(townhallGold(current, rules))
    }
    expect(gold).toEqual([0, 1, 2, 3])
    expect(current.buildings.townhall).toBe(3)
    expect(current.availableRecruits).toEqual(emptyTown.availableRecruits)
    expect(current.weeklyGrowth).toEqual(emptyTown.weeklyGrowth)
    expect(build(current, rich, 'townhall', rules)).toMatchObject({
      ok: false,
      violation: { message: 'This building is at its highest level' },
    })
  })

  it('shares the one purchase of the day', () => {
    const built = build(emptyTown, rich, 'townhall', rules)
    if (!built.ok) throw new Error(built.violation.message)
    const after = deepFreeze(built.value.town)
    expect(build(after, rich, 'militia', rules)).toMatchObject({
      ok: false,
      violation: { message: 'The town has already built today' },
    })
  })
})
