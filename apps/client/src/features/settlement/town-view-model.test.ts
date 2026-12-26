import type { Hero, OwnPlayerView } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { displayBalance } from '../../app/display-balance.js'
import { aPendingCommand, inMatch } from '../../dev/app-state.js'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../../dev/fixture-view.js'
import type { AppState } from '../../session/index.js'
import { describeTown, type RecruitCounts } from './town-view-model.js'

const away = { x: 5, y: 13 }

function appWith(own: Partial<OwnPlayerView>, change: Partial<AppState> = {}) {
  return inMatch(createFixtureView({ ownPlayer: own }), change)
}

function townOf(app: AppState, counts: RecruitCounts = {}) {
  const model = describeTown(app, counts, displayBalance)
  if (model === null) throw new Error('There is no town to show')
  return model
}

describe('recruitment', () => {
  const recruit = (
    unitTypeId: string,
    resources: { gold: number; wood: number },
    count = 0,
    change: Partial<AppState> = {},
  ) => {
    const model = townOf(appWith({ resources }, change), {
      [unitTypeId]: count,
    })
    const row = model.recruits.find(({ key }) => key === unitTypeId)
    if (row === undefined) throw new Error('Unknown unit')
    return row
  }

  it.each([
    ['the pool', 'militia', { gold: 100, wood: 0 }, 8],
    ['Gold', 'militia', { gold: 7, wood: 0 }, 3],
    ['Wood', 'archer', { gold: 100, wood: 2 }, 2],
    ['nothing to pay with', 'knight', { gold: 9, wood: 9 }, 0],
  ])('is limited by %s', (_, unitTypeId, resources, maximum) => {
    expect(recruit(unitTypeId, resources).maximum).toBe(maximum)
  })

  it('orders exactly the chosen count and shows its price', () => {
    const row = recruit('archer', { gold: 23, wood: 11 }, 3)
    expect(row.total).toBe('12 Gold, 3 Wood')
    expect(row.command).toEqual({
      type: 'town.recruit',
      townId: 'town-1',
      unitTypeId: 'archer',
      count: 3,
    })
    expect(recruit('archer', { gold: 23, wood: 11 }).command).toBeNull()
  })

  it('lowers the choice when the funds shrink', () => {
    const row = recruit('militia', { gold: 4, wood: 0 }, 8)
    expect(row).toMatchObject({ count: 2, command: { count: 2 } })
  })

  it.each<[string, Partial<AppState>]>([
    ['disconnected', { status: { kind: 'reconnecting' } }],
    ['waiting for a confirmation', { pending: aPendingCommand }],
  ])('cannot be ordered while %s', (_, change) => {
    const row = recruit('militia', { gold: 20, wood: 0 }, 2, change)
    expect(row).toMatchObject({ count: 2, command: null })
  })
})

describe('hiring', () => {
  const active = createHero('hero-1', away, 8)
  const available: Hero = {
    ...createHero('hero-2', away, 0),
    status: 'available',
    position: null,
    army: { stacks: [] },
  }
  const second = (
    own: Partial<OwnPlayerView>,
    change: Partial<AppState> = {},
  ) =>
    townOf(appWith({ heroes: [active, available], ...own }, change)).heroes[1]

  it('offers an available hero for its price', () => {
    expect(second({})).toMatchObject({
      button: {
        label: 'Hire for 15 Gold',
        command: { type: 'hero.buyBack', townId: 'town-1', heroId: 'hero-2' },
      },
      reason: null,
    })
  })

  it('offers a defeated hero back for the same price', () => {
    const defeated: Hero = { ...available, status: 'defeated' }
    expect(second({ heroes: [active, defeated] })?.button?.label).toBe(
      'Buy back for 15 Gold',
    )
  })

  it.each<[string, Partial<OwnPlayerView>, string]>([
    ['funds', { resources: { gold: 14, wood: 99 } }, 'cannot afford'],
    [
      'a free town tile',
      { heroes: [createHero('hero-1', fixtureTownPosition, 8), available] },
      'stands on the town',
    ],
  ])('explains missing %s', (_, own, reason) => {
    const row = second(own)
    expect(row?.reason).toContain(reason)
    expect(row?.button?.command).toBeNull()
  })

  it('explains the limit of active heroes', () => {
    const third = { ...available, id: 'hero-3' }
    const heroes = [active, createHero('hero-2', away, 8), third]
    const row = townOf(appWith({ heroes })).heroes[2]
    expect(row?.reason).toContain('more than 2 active heroes')
    expect(row?.button?.command).toBeNull()
  })

  it('is disabled after the end of the turn, and says so', () => {
    const app = appWith({ heroes: [active, available], ready: true })
    expect(townOf(app).block).toContain('ended your turn')
    expect(townOf(app).heroes[1]?.button?.command).toBeNull()
  })
})

describe('unit levels in the garrison', () => {
  it('shows the level and the experience still needed', () => {
    const { town } = createFixtureView().ownPlayer
    const garrison = {
      stacks: [
        { unitTypeId: 'militia', count: 5, level: 0, experienceToNext: 15 },
      ],
    }
    expect(townOf(appWith({ town: { ...town, garrison } })).garrison).toEqual([
      { key: 'militia', name: 'Militia · level 0, 15 XP to next', count: '5' },
    ])
  })
})

describe('unit building upgrades', () => {
  const militiaAt = (level: number) => {
    const base = createFixtureView().ownPlayer
    const buildings = { ...base.town.buildings, militia: level }
    const app = appWith({
      resources: { gold: 20, wood: 10 },
      town: { ...base.town, buildings },
    })
    return townOf(app).recruits.find(({ key }) => key === 'militia')?.building
  }

  it('offers an upgrade from level 1', () => {
    expect(militiaAt(1)).toMatchObject({
      status: 'Building level 1 · 8 per week',
      offer: 'Level 2: 10 Gold, 5 Wood · 12 per week',
      label: 'Upgrade',
      command: { type: 'town.build', buildingId: 'militia' },
    })
  })

  it('has no button at the highest level', () => {
    expect(militiaAt(2)).toMatchObject({
      status: 'Building level 2 · 12 per week',
      offer: 'Highest level',
      label: null,
      command: null,
    })
  })
})

describe('unit buildings', () => {
  const unbuilt = { townhall: 0, militia: 0, archer: 0, knight: 0 }
  const row = (
    own: { gold?: number; wood?: number; builtToday?: boolean },
    pending: string | null = null,
    change: Partial<AppState> = {},
  ) => {
    const base = createFixtureView().ownPlayer
    const app = appWith(
      {
        resources: { gold: own.gold ?? 20, wood: own.wood ?? 10 },
        town: {
          ...base.town,
          buildings: unbuilt,
          builtToday: own.builtToday ?? false,
        },
      },
      change,
    )
    const model = describeTown(app, {}, displayBalance, pending)
    const found = model?.recruits.find(({ key }) => key === 'militia')
    if (model === null || found === undefined) throw new Error('No militia')
    return { ...found.building, notice: model.buildNotice }
  }

  it('shows the price and the effect of the next level', () => {
    expect(row({})).toMatchObject({
      status: 'Building not built',
      offer: 'Level 1: 6 Gold, 3 Wood · 8 per week, 4 at once',
      label: 'Build',
      reason: null,
      command: {
        type: 'town.build',
        townId: 'town-1',
        buildingId: 'militia',
      },
      isAsking: false,
      notice: 'Your town can build once today.',
    })
  })

  it('asks before it builds', () => {
    expect(row({}, 'militia').isAsking).toBe(true)
    expect(row({}, 'archer').isAsking).toBe(false)
  })

  it.each([
    ['too little Gold', { gold: 5 }, 'You cannot afford this building.'],
    ['too little Wood', { wood: 2 }, 'You cannot afford this building.'],
    ['a purchase today', { builtToday: true }, 'Already built today.'],
  ])('is unavailable with %s', (_, own, reason) => {
    expect(row(own, 'militia')).toMatchObject({
      reason,
      command: null,
      isAsking: false,
    })
  })

  it('says that the town has built today', () => {
    expect(row({ builtToday: true }).notice).toBe(
      'Your town has already built today.',
    )
  })

  it('cannot be bought while disconnected', () => {
    const change = { status: { kind: 'reconnecting' } } as const
    expect(row({}, null, change).command).toBeNull()
  })
})

describe('the Townhall', () => {
  const townhallAt = (level: number, gold = 20) => {
    const base = createFixtureView().ownPlayer
    const buildings = { ...base.town.buildings, townhall: level }
    const app = appWith({
      resources: { gold, wood: 0 },
      town: { ...base.town, buildings },
    })
    return townOf(app).townhall
  }

  it.each([
    [0, 'Building not built', 'Level 1: 5 Gold · +1 Gold per day', 'Build'],
    [
      1,
      'Building level 1 · +1 Gold per day',
      'Level 2: 7 Gold · +2 Gold per day',
      'Upgrade',
    ],
    [3, 'Building level 3 · +3 Gold per day', 'Highest level', null],
  ])('shows level %i', (level, status, offer, label) => {
    expect(townhallAt(level)).toMatchObject({ status, offer, label })
  })

  it('is unavailable without enough Gold', () => {
    expect(townhallAt(0, 4)).toMatchObject({
      reason: 'You cannot afford this building.',
      command: null,
    })
  })
})
