import type { ArtifactType, Hero } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { equip, unequip, wornModifiers } from './equipment.js'
import { createHero } from './hero.js'

const catalogue: Record<string, ArtifactType> = {
  cap: { name: 'Cap', slot: 'helmet', level: 1, modifiers: { defense: 1 } },
  helm: {
    name: 'Helm',
    slot: 'helmet',
    level: 2,
    modifiers: { damage: 2, defense: -1 },
  },
  boots: { name: 'Boots', slot: 'boots', level: 1, modifiers: { movement: 1 } },
}

const registry = {
  catalogue,
  items: {
    'item-1': { id: 'item-1', typeId: 'cap' },
    'item-2': { id: 'item-2', typeId: 'helm' },
    'item-3': { id: 'item-3', typeId: 'boots' },
  },
}

const carrying = (
  inventory: string[],
  equipment: Hero['equipment'] = {},
): Hero => ({ ...createHero('h', 'a'), inventory, equipment })

const refused = (code: string) => ({ ok: false, violation: { code } })

describe('equip', () => {
  it('moves a carried artifact into the slot of its type', () => {
    expect(equip(carrying(['item-1']), 'item-1', registry)).toEqual({
      ok: true,
      value: carrying([], { helmet: 'item-1' }),
    })
  })

  it('swaps with the artifact worn in the same slot, also when full', () => {
    const carried = ['item-2', 'u', 'v', 'w', 'x', 'y']
    const worn = carrying(carried, { helmet: 'item-1' })
    expect(equip(worn, 'item-2', registry)).toEqual({
      ok: true,
      value: carrying(['u', 'v', 'w', 'x', 'y', 'item-1'], {
        helmet: 'item-2',
      }),
    })
  })

  it('refuses an artifact that the hero does not carry', () => {
    expect(equip(carrying([]), 'item-1', registry)).toMatchObject(
      refused('ILLEGAL_ACTION'),
    )
  })
})

describe('unequip', () => {
  it('returns the artifact to the inventory', () => {
    const worn = carrying([], { helmet: 'item-1' })
    expect(unequip(worn, 'helmet', 6)).toEqual({
      ok: true,
      value: carrying(['item-1']),
    })
  })

  it('refuses an empty slot', () => {
    expect(unequip(carrying([]), 'boots', 6)).toMatchObject(
      refused('ILLEGAL_ACTION'),
    )
  })

  it('refuses when the inventory is full', () => {
    const worn = carrying(['u', 'v'], { helmet: 'item-1' })
    expect(unequip(worn, 'helmet', 2)).toMatchObject(refused('INVENTORY_FULL'))
  })
})

describe('wornModifiers', () => {
  it('sums the worn artifacts and ignores the carried ones', () => {
    const hero = carrying(['item-1'], { helmet: 'item-2', boots: 'item-3' })
    expect(wornModifiers(hero, registry)).toEqual({
      damage: 2,
      defense: -1,
      health: 0,
      speed: 0,
      initiative: 0,
      movement: 1,
    })
  })
})
