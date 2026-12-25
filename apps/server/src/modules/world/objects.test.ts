import type { Coord, HeroId } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  coordKey,
  dropItems,
  objectAt,
  removeObject,
  replaceObject,
  type World,
} from './index.js'
import { at, deepFreeze, drawWorld } from './world.test-support.js'

const noHeroes: ReadonlyMap<string, HeroId> = new Map()

function heroesAt(...coords: Coord[]): ReadonlyMap<string, HeroId> {
  return new Map(
    coords.map((coord, index) => [coordKey(coord), `hero-${index}`]),
  )
}

function itemPositions(world: World): Record<string, Coord> {
  return Object.fromEntries(
    world.tiles.flat().flatMap(({ coord }) => {
      const value = objectAt(world, coord)?.value
      return value?.kind === 'item' ? [[value.itemId, coord]] : []
    }),
  )
}

describe('objectAt', () => {
  const world = drawWorld('R.', '#.')

  it('returns the object with its id, or null', () => {
    expect(objectAt(world, { x: 0, y: 0 })).toEqual({
      id: 'R0,0',
      value: world.objects['R0,0'],
    })
    expect(objectAt(world, { x: 1, y: 0 })).toBeNull()
    expect(objectAt(world, { x: 5, y: 5 })).toBeNull()
  })
})

describe('removeObject', () => {
  it('removes the object from the list and from its tile only', () => {
    const world = drawWorld('RC', '..')
    const changed = removeObject(world, 'R0,0')

    expect(changed).toEqual({
      size: 2,
      tiles: [
        [
          {
            coord: { x: 0, y: 0 },
            terrain: 'grassland',
            blocked: false,
            zoneId: 'start-a',
            biome: 'grassland',
            movementCost: 1,
          },
          world.tiles[0]?.[1],
        ],
        world.tiles[1],
      ],
      objects: { 'C1,0': world.objects['C1,0'] },
    })
    expect(changed.tiles[0]?.[0]).not.toHaveProperty('objectId')
    expect(objectAt(world, { x: 0, y: 0 })).not.toBeNull()
  })

  it('rejects an unknown object', () => {
    expect(() => removeObject(drawWorld('.'), 'missing')).toThrow('missing')
  })
})

describe('replaceObject', () => {
  it('changes the value and keeps the id and position', () => {
    const world = drawWorld('.R', 'I.')
    const value = deepFreeze({
      kind: 'resource' as const,
      resource: 'wood' as const,
      amount: 1,
      collected: false,
    })
    const changed = replaceObject(world, 'R1,0', value)

    expect(objectAt(changed, { x: 1, y: 0 })).toEqual({ id: 'R1,0', value })
    expect(changed.tiles).toEqual(world.tiles)
    expect(changed.objects['I0,1']).toEqual(world.objects['I0,1'])
  })

  it('rejects an unknown object', () => {
    expect(() =>
      replaceObject(drawWorld('.'), 'missing', { kind: 'town', townId: 'a' }),
    ).toThrow('missing')
  })
})

describe('dropItems', () => {
  const centre = { x: 2, y: 2 }
  const emptyWorld = drawWorld('.....', '.....', '.....', '.....', '.....')
  const items = (count: number) =>
    deepFreeze(Array.from({ length: count }, (_, index) => `item-${index}`))

  it('starts at the origin, then goes by distance, row, and column', () => {
    const { world, destroyed } = dropItems(
      emptyWorld,
      centre,
      items(10),
      noHeroes,
    )
    expect(destroyed).toEqual([])
    expect(Object.entries(itemPositions(world)).sort()).toEqual(
      at(
        [2, 2],
        [1, 1],
        [2, 1],
        [3, 1],
        [1, 2],
        [3, 2],
        [1, 3],
        [2, 3],
        [3, 3],
        [0, 0],
      ).map((coord, index) => [`item-${index}`, coord]),
    )
  })

  it('skips an origin with an object, obstacles, objects, and heroes', () => {
    const world = drawWorld('.....', '.#R..', '..T..', '.....', '.....')
    const dropped = dropItems(
      world,
      centre,
      items(2),
      heroesAt({ x: 3, y: 1 }, { x: 1, y: 2 }),
    )
    expect(itemPositions(dropped.world)).toEqual({
      'item-0': { x: 3, y: 2 },
      'item-1': { x: 1, y: 3 },
    })
    expect(objectAt(dropped.world, centre)).toEqual(objectAt(world, centre))
  })

  it('skips the origin while a hero still stands on it', () => {
    const { world } = dropItems(emptyWorld, centre, items(1), heroesAt(centre))
    expect(itemPositions(world)).toEqual({ 'item-0': { x: 1, y: 1 } })
  })

  it('destroys the items that find no free tile, in order', () => {
    const { world, destroyed } = dropItems(
      drawWorld('#.', 'RC'),
      { x: 0, y: 1 },
      items(3),
      noHeroes,
    )
    expect(itemPositions(world)).toEqual({ 'item-0': { x: 1, y: 0 } })
    expect(destroyed).toEqual(['item-1', 'item-2'])
  })

  it('never reuses the id of an object that is on the map', () => {
    const first = dropItems(emptyWorld, centre, ['a', 'b'], noHeroes).world
    const firstId = objectAt(first, centre)?.id ?? ''
    const second = dropItems(
      deepFreeze(removeObject(first, firstId)),
      centre,
      ['c', 'd'],
      noHeroes,
    ).world
    expect(Object.keys(itemPositions(second)).sort()).toEqual(['b', 'c', 'd'])
    expect(Object.keys(second.objects)).toHaveLength(3)
  })

  it('changes nothing without items', () => {
    expect(dropItems(emptyWorld, centre, [], noHeroes)).toEqual({
      world: emptyWorld,
      destroyed: [],
    })
  })
})
