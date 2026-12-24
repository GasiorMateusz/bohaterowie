import type { Army, Coord, MapObject } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { generateWorld, type GeneratedWorld, type MapRules } from '../index.js'
import { deepFreeze } from '../world.test-support.js'
import { isEverythingReachable } from './reachability.js'

/** The approved values; the module may not import the server configuration. */
const rules: MapRules = deepFreeze({
  size: 20,
  obstaclePercent: 15,
  townCornerSize: 5,
  maxSeeds: 50,
  goldPiles: { count: 6, amount: { minimum: 5, maximum: 10 } },
  woodPiles: { count: 4, amount: { minimum: 3, maximum: 6 } },
  camps: {
    count: 4,
    guardStrength: { minimum: 6, maximum: 10 },
    rewards: [{ militia: 5 }, { archer: 3 }],
  },
  neutralGroups: {
    count: 6,
    strength: { minimum: 8, maximum: 20 },
    reward: { gold: 8, wood: 4 },
  },
  items: { count: 4 },
})
const unitStrength = deepFreeze({ militia: 1, archer: 2, knight: 5 })
const townIds = deepFreeze(['town-a', 'town-b'] as const)

function generate(
  firstSeed: number,
  changes: Partial<MapRules> = {},
  strengths: Record<string, number> = unitStrength,
): GeneratedWorld {
  return generateWorld(
    deepFreeze({
      rules: { ...rules, ...changes },
      firstSeed,
      townIds,
      unitStrength: strengths,
    }),
  )
}

const maps = Array.from({ length: 200 }, (_, index) => generate(index * 1000))

interface Placed {
  coord: Coord
  id: string
  value: MapObject
}

function placedObjects({ world }: GeneratedWorld): Placed[] {
  return world.tiles.flat().flatMap(({ coord, objectId }) => {
    const value = objectId === undefined ? undefined : world.objects[objectId]
    return objectId === undefined || value === undefined
      ? []
      : [{ coord, id: objectId, value }]
  })
}

function kindOf(value: MapObject): string {
  return value.kind === 'resource' ? value.resource : value.kind
}

function countKinds(objects: readonly Placed[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const { value } of objects) {
    counts[kindOf(value)] = (counts[kindOf(value)] ?? 0) + 1
  }
  return counts
}

/** Fails on repeated unit types and on empty stacks. */
function strengthOf(
  army: Army,
  strengths: Record<string, number> = unitStrength,
): number {
  const types = army.stacks.map(({ unitTypeId }) => unitTypeId)
  expect(new Set(types).size).toBe(types.length)
  return army.stacks.reduce((total, { unitTypeId, count }) => {
    expect(count).toBeGreaterThan(0)
    return total + count * (strengths[unitTypeId] ?? Number.NaN)
  }, 0)
}

/**
 * Negative on the first town's side of the dividing diagonal, positive on the
 * second town's side, and zero on the diagonal.
 */
function sideOf({ townPositions: [town] }: GeneratedWorld, coord: Coord) {
  const across = town.x < 10 ? coord.x : 19 - coord.x
  const down = town.y < 10 ? coord.y : 19 - coord.y
  return across + down - 19
}

function valuesOfKind<K extends MapObject['kind']>(
  kind: K,
): Extract<MapObject, { kind: K }>[] {
  return maps.flatMap((map) =>
    Object.values(map.world.objects).filter(
      (value): value is Extract<MapObject, { kind: K }> => value.kind === kind,
    ),
  )
}

function sortedSet(values: readonly number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

function range(minimum: number, maximum: number): number[] {
  return Array.from({ length: maximum - minimum + 1 }, (_, i) => minimum + i)
}

describe('generateWorld with the approved rules', () => {
  // Checks every tile of every map, which takes seconds on a busy computer.
  it(
    'lays out a square of tiles and exactly 15% obstacles',
    { timeout: 30_000 },
    () => {
      for (const { world } of maps) {
        expect(world.size).toBe(20)
        expect(world.tiles.map((row) => row.map(({ coord }) => coord))).toEqual(
          range(0, 19).map((y) => range(0, 19).map((x) => ({ x, y }))),
        )
        const tiles = world.tiles.flat()
        expect(tiles.filter(({ blocked }) => blocked)).toHaveLength(60)
        for (const { terrain, blocked } of tiles) {
          expect(blocked ? ['mountain'] : ['grass', 'forest']).toContain(
            terrain,
          )
        }
      }
    },
  )

  it('places every object once, on a passable tile', () => {
    for (const map of maps) {
      const placed = placedObjects(map)
      expect(placed.map(({ id }) => id).sort()).toEqual(
        Object.keys(map.world.objects).sort(),
      )
      expect(countKinds(placed)).toEqual({
        gold: 6,
        wood: 4,
        camp: 4,
        neutral: 6,
        item: 4,
        town: 2,
      })
      for (const { coord } of placed) {
        expect(map.world.tiles[coord.y]?.[coord.x]?.blocked).toBe(false)
      }
    }
  })

  it('puts the towns in opposite corners, in the order of their ids', () => {
    const cornersOfFirstTown = new Set<string>()
    const offsets: number[] = []
    for (const map of maps) {
      const [first, second] = map.townPositions
      const towns = placedObjects(map).filter(({ value }) =>
        townIds.some((id) => value.kind === 'town' && value.townId === id),
      )
      expect(towns).toHaveLength(2)
      expect(towns).toContainEqual(
        expect.objectContaining({
          coord: first,
          value: { kind: 'town', townId: 'town-a' },
        }),
      )
      expect(towns).toContainEqual(
        expect.objectContaining({
          coord: second,
          value: { kind: 'town', townId: 'town-b' },
        }),
      )
      for (const axis of ['x', 'y'] as const) {
        const [low = NaN, high = NaN] = sortedSet([first[axis], second[axis]])
        expect(low).toBeLessThan(5)
        expect(high).toBeGreaterThanOrEqual(15)
        offsets.push(low, 19 - high)
      }
      cornersOfFirstTown.add(`${first.x < 10},${first.y < 10}`)
    }
    expect(cornersOfFirstTown.size).toBe(4)
    expect(sortedSet(offsets)).toEqual([0, 1, 2, 3, 4])
  })

  it('divides every kind of object evenly between the halves', () => {
    for (const map of maps) {
      const objects = placedObjects(map)
      const half = { gold: 3, wood: 2, camp: 2, neutral: 3, item: 2, town: 1 }
      expect(
        countKinds(objects.filter(({ coord }) => sideOf(map, coord) < 0)),
      ).toEqual(half)
      expect(
        countKinds(objects.filter(({ coord }) => sideOf(map, coord) > 0)),
      ).toEqual(half)
    }
  })

  it('makes everything reachable from both towns', () => {
    expect(maps.every(({ world }) => isEverythingReachable(world))).toBe(true)
  })

  it('draws amounts and strengths from the whole range', () => {
    const piles = valuesOfKind('resource')
    const amounts = (resource: string) =>
      sortedSet(
        piles
          .filter((pile) => pile.resource === resource)
          .map(({ amount }) => amount),
      )
    expect(amounts('gold')).toEqual(range(5, 10))
    expect(amounts('wood')).toEqual(range(3, 6))
    expect(piles.every(({ collected }) => !collected)).toBe(true)

    const camps = valuesOfKind('camp')
    expect(sortedSet(camps.map(({ guard }) => strengthOf(guard)))).toEqual(
      range(6, 10),
    )
    expect(camps.every(({ cleared }) => !cleared)).toBe(true)
    expect(new Set(camps.map(({ reward }) => JSON.stringify(reward)))).toEqual(
      new Set([
        '{"stacks":[{"unitTypeId":"militia","count":5}]}',
        '{"stacks":[{"unitTypeId":"archer","count":3}]}',
      ]),
    )

    const neutrals = valuesOfKind('neutral')
    expect(sortedSet(neutrals.map(({ army }) => strengthOf(army)))).toEqual(
      range(8, 20),
    )
    for (const { reward, defeated } of neutrals) {
      expect(reward).toEqual({ gold: 8, wood: 4 })
      expect(defeated).toBe(false)
    }
  })

  it('lists each item on the map once', () => {
    for (const { world, items } of maps) {
      const onMap = Object.values(world.objects).flatMap((value) =>
        value.kind === 'item' ? [value.itemId] : [],
      )
      expect(new Set(onMap).size).toBe(4)
      expect(items.map(({ id }) => id).sort()).toEqual(onMap.sort())
      for (const { typeId } of items) {
        expect(['amulet', 'ring', 'banner', 'horn']).toContain(typeId)
      }
    }
  })

  it('uses ids that say nothing about content or position', () => {
    const kindsOfFirstId = new Set<string>()
    const typesOfFirstItem = new Set<string>()
    const halvesOfFirstItem = new Set<boolean>()
    for (const map of maps) {
      const firstItem = map.items.find(({ id }) => id === 'item-1')
      typesOfFirstItem.add(firstItem?.typeId ?? 'missing')
      for (const { id, coord, value } of placedObjects(map)) {
        expect(id).toMatch(/^object-\d+$/)
        if (id === 'object-1') {
          kindsOfFirstId.add(kindOf(value))
        }
        if (value.kind === 'item' && value.itemId === 'item-1') {
          halvesOfFirstItem.add(sideOf(map, coord) < 0)
        }
      }
    }
    expect(kindsOfFirstId.size).toBe(6)
    expect(typesOfFirstItem.size).toBe(4)
    expect(halvesOfFirstItem.size).toBe(2)
  })
})

describe('generateWorld seeds', () => {
  it('repeats the same map for the same seed only', () => {
    expect(generate(42)).toEqual(generate(42))
    expect(generate(42).world).not.toEqual(generate(43).world)
  })

  it('moves on to the next seed after an invalid map', () => {
    const crowded = { obstaclePercent: 45 }
    const retried = range(0, 20)
      .map((firstSeed) => ({ firstSeed, map: generate(firstSeed, crowded) }))
      .find(({ firstSeed, map }) => map.seed !== firstSeed)
    if (retried === undefined) {
      throw new Error('No seed needed a retry')
    }
    const { firstSeed, map } = retried
    const attempts = map.seed - firstSeed + 1
    expect(generate(map.seed, crowded)).toEqual(map)
    expect(generate(firstSeed, { ...crowded, maxSeeds: attempts })).toEqual(map)
    expect(() =>
      generate(firstSeed, { ...crowded, maxSeeds: attempts - 1 }),
    ).toThrow(`${attempts - 1} attempts`)
  })

  it('wraps seeds to 32 bits', () => {
    expect(generate(2 ** 32 + 42)).toEqual(generate(42))
    expect(generate(-1).seed).toBe(2 ** 32 - 1)
  })
})

describe('generateWorld with impossible rules', () => {
  it.each([99, 100])('gives up at %i%% obstacles', (obstaclePercent) => {
    expect(() => generate(1, { obstaclePercent, maxSeeds: 7 })).toThrow(
      'No valid map found in 7 attempts',
    )
  })

  it('names a strength that no army can have, whatever the seed', () => {
    for (const seed of range(1, 20)) {
      expect(() => generate(seed, {}, { archer: 2, knight: 5 })).not.toThrow()
      expect(() => generate(seed, {}, { archer: 3, knight: 5 })).toThrow(
        'strength of exactly 7',
      )
    }
  })

  it('hits the exact strength when some unit counts lead nowhere', () => {
    const strengths = { archer: 3, knight: 5 }
    const camps = {
      ...rules.camps,
      guardStrength: { minimum: 8, maximum: 10 },
    }
    const { world } = generate(5, { camps }, strengths)
    for (const value of Object.values(world.objects)) {
      if (value.kind === 'camp') {
        expect(range(8, 10)).toContain(strengthOf(value.guard, strengths))
      }
    }
  })
})
