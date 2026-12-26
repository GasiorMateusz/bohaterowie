import { describe, expect, it } from 'vitest'
import { defaultMapRules } from '../../../tests/support/map-defaults.js'
import type { World, ZoneId } from '../model.js'
import { generateWorld } from './generate-world.js'
import type { MapRules } from './map-rules.js'
import { unitStrength } from './map-plan.test-support.js'

const rules: MapRules = structuredClone(defaultMapRules)

function generate(seed: number): World {
  return generateWorld({
    rules,
    firstSeed: seed,
    townIds: ['town-a', 'town-b'],
    unitStrength,
  }).world
}

/** Counts the objects of each kind on the tiles of one zone. */
function countsIn(world: World, zone: ZoneId): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const tile of world.tiles.flat()) {
    if (tile.zoneId !== zone || tile.objectId === undefined) continue
    const object = world.objects[tile.objectId]
    if (object === undefined) continue
    const key =
      object.kind === 'resource' ? `${object.resource}` : `${object.kind}`
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}

describe('map objects', () => {
  it.each([1, 2, 3])(
    'gives each start zone the same contents (seed %i)',
    (seed) => {
      const world = generate(seed)
      // The town itself stands on the start zone, next to its objects.
      const expected = { gold: 1, wood: 1, camp: 1, neutral: 1, town: 1 }
      expect(countsIn(world, 'start-a')).toEqual(expected)
      expect(countsIn(world, 'start-b')).toEqual(expected)
    },
  )

  it.each([1, 2, 3])(
    'gives each neutral zone its richer contents (seed %i)',
    (seed) => {
      const world = generate(seed)
      const expected = { gold: 2, wood: 1, camp: 1, neutral: 2, item: 2 }
      expect(countsIn(world, 'neutral-1')).toEqual(expected)
      expect(countsIn(world, 'neutral-2')).toEqual(expected)
    },
  )

  it('places no object on a barrier, obstacle, or passage other than a guard', () => {
    const world = generate(4)
    for (const tile of world.tiles.flat()) {
      if (tile.objectId === undefined) continue
      expect(tile.blocked).toBe(false)
      const object = world.objects[tile.objectId]
      if (tile.terrain === 'passage') {
        expect(object?.kind).toBe('neutral')
      }
    }
  })
})

describe('object levels and artifacts', () => {
  const generateWith = (changes: Partial<MapRules>): World =>
    generateWorld({
      rules: { ...rules, ...changes },
      firstSeed: 1,
      townIds: ['town-a', 'town-b'],
      unitStrength,
    }).world

  it.each([
    [
      'high piles',
      { resourcePiles: 'high', guardedObjects: 'normal' },
      { gold: 2, wood: 2, camp: 1, neutral: 1, town: 1 },
      { gold: 4, wood: 2, camp: 1, neutral: 2, item: 2 },
    ],
    [
      'high camps',
      { resourcePiles: 'normal', guardedObjects: 'high' },
      { gold: 1, wood: 1, camp: 2, neutral: 2, town: 1 },
      { gold: 2, wood: 1, camp: 2, neutral: 4, item: 2 },
    ],
    [
      'all low',
      { resourcePiles: 'low', guardedObjects: 'low' },
      { gold: 1, wood: 1, camp: 1, neutral: 1, town: 1 },
      { gold: 1, wood: 1, camp: 1, neutral: 1, item: 2 },
    ],
  ] as const)('gives %s in every zone', (_, objectLevels, start, neutral) => {
    const world = generateWith({ objectLevels })

    expect(countsIn(world, 'start-a')).toEqual(start)
    expect(countsIn(world, 'start-b')).toEqual(start)
    expect(countsIn(world, 'neutral-1')).toEqual(neutral)
    expect(countsIn(world, 'neutral-2')).toEqual(neutral)
  })

  it.each([0, 8, 12])(
    'splits %i artifacts between the neutral zones',
    (artifacts) => {
      const world = generateWith({ artifacts })

      for (const zone of ['neutral-1', 'neutral-2'] as const) {
        expect(countsIn(world, zone).item ?? 0).toBe(artifacts / 2)
      }
      expect(countsIn(world, 'start-a').item).toBeUndefined()
      expect(countsIn(world, 'start-b').item).toBeUndefined()
      expect(Object.keys(world.objects).length).toBeGreaterThan(0)
    },
  )
})
