import type {
  Hero,
  ItemTransfer,
  TransferDirection,
  UnitTransfer,
} from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  activateHero,
  addUnits,
  countUnits,
  createArmy,
  createHero,
  defeatHero,
  exchange,
  pickUpItem,
  renewMovement,
  type ExchangeSide,
} from './index.js'

const INVENTORY_LIMIT = 3

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const activeHero: Hero = deepFreeze({
  id: 'hero-1',
  ownerId: 'player-1',
  status: 'active',
  position: { x: 3, y: 4 },
  movementRemaining: 2,
  army: createArmy({ militia: 10, archer: 3 }),
  inventory: ['item-b', 'item-a'],
  equipment: {},
  activePath: [{ x: 4, y: 4 }],
  experience: 120,
  level: 2,
  statPoints: 1,
  damageBonus: 1,
  defenseBonus: 0,
})

describe('createArmy', () => {
  it('builds one stack per unit type and leaves out zero counts', () => {
    expect(createArmy({ militia: 10, archer: 0, knight: 1 })).toEqual({
      stacks: [
        { unitTypeId: 'militia', count: 10 },
        { unitTypeId: 'knight', count: 1 },
      ],
    })
    expect(createArmy({})).toEqual({ stacks: [] })
  })

  it.each([-1, 1.5, Number.NaN])('throws for the count %s', (count) => {
    expect(() => createArmy({ militia: count })).toThrow(RangeError)
  })
})

describe('addUnits', () => {
  it('merges into existing stacks and appends new ones', () => {
    const army = deepFreeze(createArmy({ militia: 10, archer: 3 }))
    const added = deepFreeze([
      { unitTypeId: 'archer', count: 2 },
      { unitTypeId: 'knight', count: 1 },
      { unitTypeId: 'knight', count: 1 },
      { unitTypeId: 'dragon', count: 0 },
    ])
    expect(addUnits(army, added)).toEqual(
      createArmy({ militia: 10, archer: 5, knight: 2 }),
    )
  })
})

describe('countUnits', () => {
  it('adds up all stacks', () => {
    expect(countUnits(createArmy({ militia: 10, archer: 3 }))).toBe(13)
    expect(countUnits(createArmy({}))).toBe(0)
  })
})

describe('hero status', () => {
  it('creates an off-board hero without army or items', () => {
    expect(createHero('hero-2', 'player-1')).toEqual({
      id: 'hero-2',
      ownerId: 'player-1',
      status: 'available',
      position: null,
      movementRemaining: 0,
      army: { stacks: [] },
      inventory: [],
      equipment: {},
      activePath: null,
      experience: 0,
      level: 1,
      statPoints: 0,
      damageBonus: 0,
      defenseBonus: 0,
    })
  })

  it('activates a hero with full movement and keeps its army and items', () => {
    const hero = deepFreeze({
      ...createHero('hero-2', 'player-1'),
      army: createArmy({ militia: 10 }),
      inventory: ['item-a'],
    })
    expect(activateHero(hero, { x: 1, y: 2 }, 8)).toEqual({
      ...hero,
      status: 'active',
      position: { x: 1, y: 2 },
      movementRemaining: 8,
    })
  })

  it('takes all but its progress from a defeated hero and returns its items', () => {
    expect(defeatHero(activeHero)).toEqual({
      hero: {
        id: 'hero-1',
        ownerId: 'player-1',
        status: 'defeated',
        position: null,
        movementRemaining: 0,
        army: { stacks: [] },
        inventory: [],
        equipment: {},
        activePath: null,
        experience: 120,
        level: 2,
        statPoints: 1,
        damageBonus: 1,
        defenseBonus: 0,
      },
      droppedItems: ['item-b', 'item-a'],
    })
  })

  it('drops the worn artifacts too and leaves the slots empty', () => {
    const wearing = { ...activeHero, equipment: { helmet: 'item-c' } }
    const { hero, droppedItems } = defeatHero(wearing)
    expect(droppedItems).toEqual(['item-b', 'item-a', 'item-c'])
    expect(hero.equipment).toEqual({})
  })

  it('keeps the progress of a defeated hero when it returns to the board', () => {
    const { hero: defeated } = defeatHero(activeHero)
    expect(activateHero(defeated, { x: 0, y: 0 }, 8)).toMatchObject({
      status: 'active',
      experience: 120,
      level: 2,
      statPoints: 1,
      damageBonus: 1,
      defenseBonus: 0,
    })
  })

  it('renews the movement of an active hero only', () => {
    expect(renewMovement(activeHero, 8)).toEqual({
      ...activeHero,
      movementRemaining: 8,
    })
    const available = deepFreeze(createHero('hero-2', 'player-1'))
    expect(renewMovement(available, 8)).toBe(available)
    const { hero: defeated } = deepFreeze(defeatHero(activeHero))
    expect(renewMovement(defeated, 8)).toBe(defeated)
  })
})

describe('pickUpItem', () => {
  it('fills the last free place', () => {
    expect(pickUpItem(activeHero, 'item-c', INVENTORY_LIMIT)).toEqual({
      ok: true,
      value: { ...activeHero, inventory: ['item-b', 'item-a', 'item-c'] },
    })
  })

  it('rejects an item at the limit', () => {
    expect(pickUpItem(activeHero, 'item-c', 2)).toMatchObject({
      ok: false,
      violation: { code: 'INVENTORY_FULL' },
    })
  })
})

describe('exchange', () => {
  function side(
    units: Record<string, number>,
    inventory: string[] | null = [],
  ): ExchangeSide {
    return deepFreeze({ army: createArmy(units), inventory })
  }

  function give(unitTypeId: string, count: number): UnitTransfer {
    return { unitTypeId, count, direction: 'sourceToTarget' }
  }

  function take(unitTypeId: string, count: number): UnitTransfer {
    return { unitTypeId, count, direction: 'targetToSource' }
  }

  function item(
    itemId: string,
    direction: TransferDirection = 'sourceToTarget',
  ): ItemTransfer {
    return { itemId, direction }
  }

  function run(
    source: ExchangeSide,
    target: ExchangeSide,
    units: UnitTransfer[],
    items: ItemTransfer[] = [],
  ) {
    return exchange(
      source,
      target,
      deepFreeze({ units, items }),
      INVENTORY_LIMIT,
    )
  }

  const illegal = { ok: false, violation: { code: 'ILLEGAL_ACTION' } }

  it('transfers units and items in both directions at once', () => {
    const source = side({ militia: 10, archer: 3 }, ['item-a', 'item-b'])
    const target = side({ militia: 1, knight: 2 }, ['item-c'])
    const result = run(
      source,
      target,
      [give('militia', 4), take('knight', 1)],
      [item('item-a'), item('item-c', 'targetToSource')],
    )
    expect(result).toEqual({
      ok: true,
      value: {
        source: side({ militia: 6, archer: 3, knight: 1 }, [
          'item-b',
          'item-c',
        ]),
        target: side({ militia: 5, knight: 1 }, ['item-a']),
      },
    })
  })

  it('applies the net difference of opposite transfers of one unit type', () => {
    expect(
      run(side({ militia: 5 }), side({ militia: 5 }), [
        give('militia', 5),
        take('militia', 2),
      ]),
    ).toEqual({
      ok: true,
      value: { source: side({ militia: 2 }), target: side({ militia: 8 }) },
    })
  })

  it('adds up entries of the same unit type', () => {
    const source = side({ militia: 5 })
    const target = side({})
    expect(
      run(source, target, [give('militia', 3), give('militia', 2)]),
    ).toEqual({
      ok: true,
      value: { source: side({}), target: side({ militia: 5 }) },
    })
    expect(
      run(source, target, [give('militia', 3), give('militia', 3)]),
    ).toMatchObject(illegal)
  })

  it('moves a whole army to a garrison and conserves the units', () => {
    const source = side({ militia: 10, archer: 3 }, ['item-a'])
    const garrison = side({ militia: 5 }, null)
    const result = run(source, garrison, [
      give('militia', 10),
      give('archer', 3),
    ])
    expect(result).toEqual({
      ok: true,
      value: {
        source: { army: { stacks: [] }, inventory: ['item-a'] },
        target: side({ militia: 15, archer: 3 }, null),
      },
    })
  })

  it.each([0, -1, 1.5, Number.NaN, Infinity, 2 ** 53])(
    'rejects the unit count %s',
    (count) => {
      expect(
        run(side({ militia: 5 }), side({ militia: 5 }), [
          give('militia', count),
        ]),
      ).toMatchObject(illegal)
    },
  )

  it.each(['knight', 'constructor', '__proto__'])(
    'rejects the unit type %s that the giving side does not have',
    (unitTypeId) => {
      expect(
        run(side({ militia: 5 }), side({ knight: 5 }), [give(unitTypeId, 1)]),
      ).toMatchObject(illegal)
    },
  )

  it('rejects giving units that are only received in the same exchange', () => {
    const units = [take('knight', 2), give('knight', 1)]
    expect(run(side({}), side({ knight: 2 }), units)).toMatchObject(illegal)
  })

  it('rejects more units than the target has', () => {
    expect(
      run(side({ militia: 5 }), side({ militia: 1 }), [take('militia', 2)]),
    ).toMatchObject(illegal)
  })

  it('rejects an unowned item, also in the wrong direction', () => {
    const source = side({}, ['item-a'])
    const target = side({}, ['item-b'])
    expect(run(source, target, [], [item('item-x')])).toMatchObject(illegal)
    expect(run(source, target, [], [item('item-b')])).toMatchObject(illegal)
    expect(
      run(source, target, [], [item('item-a', 'targetToSource')]),
    ).toMatchObject(illegal)
  })

  it('rejects an item that is listed twice', () => {
    const source = side({}, ['item-a'])
    expect(
      run(source, side({}), [], [item('item-a'), item('item-a')]),
    ).toMatchObject(illegal)
    expect(
      run(
        source,
        side({}),
        [],
        [item('item-a'), item('item-a', 'targetToSource')],
      ),
    ).toMatchObject(illegal)
  })

  it('rejects an item to or from a garrison', () => {
    const hero = side({}, ['item-a'])
    const garrison = side({}, null)
    expect(run(hero, garrison, [], [item('item-a')])).toMatchObject(illegal)
    expect(
      run(hero, garrison, [], [item('item-a', 'targetToSource')]),
    ).toMatchObject(illegal)
    expect(run(garrison, hero, [], [item('item-a')])).toMatchObject(illegal)
  })

  it('swaps items between two full heroes', () => {
    expect(
      run(
        side({}, ['a', 'b', 'c']),
        side({}, ['d', 'e', 'f']),
        [],
        [item('a'), item('d', 'targetToSource')],
      ),
    ).toEqual({
      ok: true,
      value: {
        source: side({}, ['b', 'c', 'd']),
        target: side({}, ['e', 'f', 'a']),
      },
    })
  })

  it('rejects a net overflow of either inventory', () => {
    const full = { ok: false, violation: { code: 'INVENTORY_FULL' } }
    expect(
      run(
        side({}, ['a', 'b']),
        side({}, ['d', 'e', 'f']),
        [],
        [item('a'), item('b'), item('d', 'targetToSource')],
      ),
    ).toMatchObject(full)
    expect(
      run(
        side({}, ['a', 'b', 'c']),
        side({}, ['d']),
        [],
        [item('d', 'targetToSource')],
      ),
    ).toMatchObject(full)
  })

  it('rejects the whole list when only the last entry is invalid', () => {
    const source = side({ militia: 5 }, ['item-a'])
    const target = side({}, [])
    const before = structuredClone({ source, target })
    expect(
      run(source, target, [give('militia', 2), give('militia', 4)]),
    ).toMatchObject(illegal)
    expect(
      run(
        source,
        target,
        [give('militia', 2)],
        [item('item-a'), item('item-x')],
      ),
    ).toMatchObject(illegal)
    expect({ source, target }).toEqual(before)
  })

  it('rejects an exchange that changes nothing', () => {
    const source = side({ militia: 5, archer: 5 })
    const target = side({ militia: 5, archer: 5 })
    expect(run(source, target, [])).toMatchObject(illegal)
    expect(
      run(source, target, [
        give('militia', 3),
        take('militia', 1),
        take('militia', 2),
      ]),
    ).toMatchObject(illegal)
  })

  it('accepts an exchange when only one unit type cancels out', () => {
    const result = run(
      side({ militia: 5, archer: 5 }),
      side({ militia: 5, archer: 5 }),
      [give('militia', 3), take('militia', 3), take('archer', 1)],
    )
    expect(result).toEqual({
      ok: true,
      value: {
        source: side({ militia: 5, archer: 6 }),
        target: side({ militia: 5, archer: 4 }),
      },
    })
  })
})

describe('unit experience in armies', () => {
  const stack = (count: number, experience?: number) => ({
    unitTypeId: 'militia',
    count,
    ...(experience === undefined ? {} : { experience }),
  })
  const side = (count: number, experience?: number): ExchangeSide => ({
    army: { stacks: [stack(count, experience)] },
    inventory: null,
  })
  const moved = (
    direction: TransferDirection,
    count: number,
  ): UnitTransfer => ({ unitTypeId: 'militia', count, direction })
  const swap = (
    source: ExchangeSide,
    target: ExchangeSide,
    units: UnitTransfer[],
  ) => {
    const result = exchange(source, target, { units, items: [] }, 3)
    if (!result.ok) throw new Error(result.violation.message)
    return [result.value.source.army.stacks, result.value.target.army.stacks]
  }

  it('adds up the experience of merged stacks', () => {
    const army = { stacks: [stack(5, 225)] }
    expect(addUnits(army, [stack(5)]).stacks).toEqual([stack(10, 225)])
    expect(addUnits(army, [stack(1, 5)]).stacks).toEqual([stack(6, 230)])
  })

  it('moves the experience with the units without creating or losing any', () => {
    expect(
      swap(side(10, 449), side(2, 4), [moved('sourceToTarget', 3)]),
    ).toEqual([[stack(7, 315)], [stack(5, 138)]])
  })

  it('takes both directions from the armies as they were', () => {
    expect(
      swap(side(10, 100), side(10), [
        moved('sourceToTarget', 5),
        moved('targetToSource', 2),
      ]),
    ).toEqual([[stack(7, 50)], [stack(13, 50)]])
  })
})
