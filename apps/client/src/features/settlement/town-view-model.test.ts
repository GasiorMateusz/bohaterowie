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
