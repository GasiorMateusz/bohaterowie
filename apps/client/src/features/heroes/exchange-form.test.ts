import type { Hero, PlayerView } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../../dev/fixture-view.js'
import { artifacts } from '../../dev/artifact-fixture.js'
import {
  describeExchange,
  findExchangePartners,
  moveItem,
  moveUnits,
  openExchange,
  reconcileExchange,
  type ExchangeForm,
} from './exchange-form.js'

const rules = {
  unitTypeIds: ['militia', 'archer', 'knight'],
  inventoryLimit: 3,
  artifacts,
}
const nextToTown = { x: 3, y: 16 }

function viewWith(
  first: Partial<Hero> = {},
  second: Partial<Hero> = {},
  viewVersion = 1,
): PlayerView {
  return createFixtureView({
    viewVersion,
    ownPlayer: {
      heroes: [
        { ...createHero('hero-1', nextToTown, 8, ['a', 'b']), ...first },
        {
          ...createHero('hero-2', fixtureTownPosition, 8, ['c', 'd']),
          ...second,
        },
      ],
    },
  })
}

const view = viewWith()
const toHero = { kind: 'hero', heroId: 'hero-2' } as const
const toGarrison = { kind: 'townGarrison', townId: 'town-1' } as const
const form = openExchange(view, 'hero-1', toHero)

function modelOf(current: ExchangeForm, currentView = view) {
  const model = describeExchange(current, currentView, rules)
  if (model === null) throw new Error('The exchange is not possible')
  return model
}

describe('findExchangePartners', () => {
  const names = (current: PlayerView, heroId: string) =>
    findExchangePartners(current, heroId).map(({ name }) => name)

  it('offers an adjacent hero, and the garrison only on the town tile', () => {
    expect(names(view, 'hero-1')).toEqual(['Hero 2'])
    expect(names(view, 'hero-2')).toEqual(['Hero 1', 'Garrison'])
  })

  it.each<[string, PlayerView]>([
    ['too far away', viewWith({ position: { x: 4, y: 15 } })],
    ['on a route', viewWith({ activePath: [{ x: 4, y: 16 }] })],
    ['defeated', viewWith({ status: 'defeated', position: null })],
  ])('offers no hero that is %s', (_, current) => {
    expect(names(current, 'hero-1')).toEqual([])
    expect(names(current, 'hero-2')).toEqual(['Garrison'])
  })
})

describe('the exchange form', () => {
  it('cannot be sent empty', () => {
    expect(modelOf(form).command).toBeNull()
    const back = moveUnits(
      moveUnits(form, view, 'militia', 1),
      view,
      'militia',
      -1,
    )
    expect(modelOf(back).command).toBeNull()
    expect(modelOf(moveItem(moveItem(form, 'a'), 'a')).command).toBeNull()
  })

  it('previews the result and sends one net transfer for each unit type', () => {
    let current = form
    for (const amount of [1, 1, 1, -1]) {
      current = moveUnits(current, view, 'militia', amount)
    }
    current = moveUnits(current, view, 'archer', -2)
    current = moveItem(moveItem(current, 'a'), 'c')

    const model = modelOf(current)
    expect(
      model.units.map(({ name, source, target }) => [name, source, target]),
    ).toEqual([
      ['Militia', '8', '12'],
      ['Archer', '5', '1'],
    ])
    expect(model.command).toEqual({
      type: 'army.exchange',
      source: { kind: 'hero', heroId: 'hero-1' },
      target: toHero,
      units: [
        { unitTypeId: 'militia', count: 2, direction: 'sourceToTarget' },
        { unitTypeId: 'archer', count: 2, direction: 'targetToSource' },
      ],
      items: [
        { itemId: 'a', direction: 'sourceToTarget' },
        { itemId: 'c', direction: 'targetToSource' },
      ],
    })
  })

  it('never moves more units than a side has', () => {
    expect(moveUnits(form, view, 'archer', 4)).toBe(form)
    expect(moveUnits(form, view, 'knight', 1)).toBe(form)
    const all = moveUnits(form, view, 'archer', 3)
    const row = modelOf(all).units.find(({ key }) => key === 'archer')
    expect(row).toMatchObject({ source: '0', canGive: false, canTake: true })
  })

  it('checks the inventory limit on the final result only', () => {
    const three = moveItem(form, 'a')
    expect(modelOf(three).command).not.toBeNull()
    const four = moveItem(three, 'b')
    expect(modelOf(four)).toMatchObject({
      command: null,
      problem: 'Hero 2 can carry only 3 items.',
    })
    expect(modelOf(moveItem(four, 'c')).command).not.toBeNull()
  })

  it('keeps items away from a garrison', () => {
    const model = modelOf(openExchange(view, 'hero-2', toGarrison))
    expect(model.itemsNote).toContain('cannot hold items')
    for (const item of model.items) {
      expect(item).toMatchObject({ canGive: false, canTake: false })
    }
  })
})

describe('an exchange form after a newer view', () => {
  const filled = moveItem(moveUnits(form, view, 'militia', 6), 'a')

  it('keeps input that is still possible', () => {
    const next = viewWith({ movementRemaining: 3 }, {}, 2)
    const result = reconcileExchange(filled, next)
    expect(result).toMatchObject({ units: { militia: 6 }, items: ['a'] })
    expect(result?.notice).toBeNull()
    expect(result?.basis.viewVersion).toBe(2)
  })

  it.each<[string, PlayerView]>([
    [
      'units are gone',
      viewWith(
        { army: { stacks: [{ unitTypeId: 'militia', count: 5 }] } },
        {},
        2,
      ),
    ],
    ['an item is gone', viewWith({ inventory: ['b'] }, {}, 2)],
  ])('starts again and says so when %s', (_, next) => {
    const result = reconcileExchange(filled, next)
    expect(result).toMatchObject({ units: {}, items: [] })
    expect(result?.notice).toContain('reset')
  })

  it('closes when the two no longer meet', () => {
    const apart = viewWith({ position: { x: 9, y: 9 } }, {}, 2)
    expect(reconcileExchange(filled, apart)).toBeNull()
  })
})

describe('artifacts in an exchange', () => {
  it('names each carried artifact with its slot and level, not as a number', () => {
    const own = viewWith({ inventory: ['a'] }, { inventory: ['c'] })
    const named = {
      ...own,
      ownPlayer: {
        ...own.ownPlayer,
        artifacts: { a: 'horned-helm', c: 'worn-boots' },
      },
    }
    expect(modelOf(form, named).items.map(({ name }) => name)).toEqual([
      'Horned Helm (Helmet, level 2)',
      'Worn Boots (Boots, level 1)',
    ])
  })
})
