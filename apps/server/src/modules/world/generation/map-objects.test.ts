import { describe, expect, it } from 'vitest'
import { defaultMapRules } from '../../../tests/support/map-defaults.js'
import type { World, ZoneId } from '../model.js'
import { generateWorld, type GeneratedWorld } from './generate-world.js'
import type { MapRules } from './map-rules.js'
import { artifactTypes, unitStrength } from './map-plan.test-support.js'

const rules: MapRules = structuredClone(defaultMapRules)

function generate(seed: number): World {
  return generateWorld({
    rules,
    firstSeed: seed,
    townIds: ['town-a', 'town-b'],
    unitStrength,
    artifactTypes,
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
      const expected = {
        gold: 1,
        wood: 1,
        camp: 1,
        neutral: 1,
        item: 2,
        town: 1,
      }
      expect(countsIn(world, 'start-a')).toEqual(expected)
      expect(countsIn(world, 'start-b')).toEqual(expected)
    },
  )

  it.each([1, 2, 3])(
    'gives each neutral zone its richer contents (seed %i)',
    (seed) => {
      const world = generate(seed)
      const expected = { gold: 2, wood: 1, camp: 1, neutral: 2, item: 4 }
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

describe('artifacts', () => {
  /** The catalogue types of a zone's items and camp rewards. */
  function artifactsIn(generated: GeneratedWorld, zone: ZoneId) {
    const typeOf = new Map(
      generated.items.map(({ id, typeId }) => [id, typeId]),
    )
    const lying: { id: string; typeId: string | undefined }[] = []
    const camps: { id: string; typeId: string | undefined }[] = []
    for (const tile of generated.world.tiles.flat()) {
      if (tile.zoneId !== zone || tile.objectId === undefined) continue
      const object = generated.world.objects[tile.objectId]
      if (object?.kind === 'item') {
        lying.push({ id: object.itemId, typeId: typeOf.get(object.itemId) })
      }
      if (object?.kind === 'camp' && object.artifactId !== undefined) {
        expect(object.reward.stacks).toEqual([])
        camps.push({
          id: object.artifactId,
          typeId: typeOf.get(object.artifactId),
        })
      }
    }
    return { lying, camps }
  }

  const typesOf = (found: readonly { typeId: string | undefined }[]) =>
    found.map(({ typeId }) => typeId).sort()

  function generated(seed: number, changes: Partial<MapRules> = {}) {
    return generateWorld({
      rules: { ...rules, ...changes },
      firstSeed: seed,
      townIds: ['town-a', 'town-b'],
      unitStrength,
      artifactTypes,
    })
  }

  it.each([1, 2, 3, 4, 5])(
    'gives the start zones the same level-1 artifacts (seed %i)',
    (seed) => {
      const map = generated(seed)
      const first = artifactsIn(map, 'start-a')
      const second = artifactsIn(map, 'start-b')
      expect(typesOf(first.lying)).toEqual(typesOf(second.lying))
      expect(new Set(typesOf(first.lying)).size).toBe(2)
      for (const { typeId } of first.lying) {
        expect(artifactTypes[1]).toContain(typeId)
      }
      expect([...first.camps, ...second.camps]).toEqual([])
    },
  )

  it.each([1, 2, 3, 4, 5])(
    'gives each neutral zone different level-2 artifacts (seed %i)',
    (seed) => {
      const map = generated(seed)
      for (const zone of ['neutral-1', 'neutral-2'] as const) {
        const { lying } = artifactsIn(map, zone)
        expect(new Set(typesOf(lying)).size).toBe(4)
        for (const { typeId } of lying) {
          expect(artifactTypes[2]).toContain(typeId)
        }
      }
    },
  )

  it('lists every artifact once, with its own id', () => {
    const map = generated(1)
    const found = (
      ['start-a', 'start-b', 'neutral-1', 'neutral-2'] as const
    ).flatMap((zone) => {
      const { lying, camps } = artifactsIn(map, zone)
      return [...lying, ...camps].map(({ id }) => id)
    })
    expect(new Set(found).size).toBe(found.length)
    expect(found.sort()).toEqual(map.items.map(({ id }) => id).sort())
  })

  it.each([
    [0, 0],
    [100, 1],
  ])(
    'with a camp chance of %i, gives %i level-3 artifact per neutral camp',
    (campPercent, count) => {
      const map = generated(2, {
        artifacts: { ...rules.artifacts, campPercent },
      })
      for (const zone of ['neutral-1', 'neutral-2'] as const) {
        const { camps } = artifactsIn(map, zone)
        expect(camps).toHaveLength(count)
        for (const { typeId } of camps) {
          expect(artifactTypes[3]).toContain(typeId)
        }
      }
      expect(artifactsIn(map, 'start-a').camps).toEqual([])
    },
  )

  it('reports an error when the artifacts do not fit on the map', () => {
    const many = Array.from({ length: 200 }, (_, index) => `type-${index}`)
    expect(() =>
      generateWorld({
        rules: {
          ...rules,
          maxSeeds: 2,
          artifacts: { ...rules.artifacts, perNeutralZone: 200 },
        },
        firstSeed: 1,
        townIds: ['town-a', 'town-b'],
        unitStrength,
        artifactTypes: { ...artifactTypes, 2: many },
      }),
    ).toThrow(/free tiles/)
  })
})

describe('object levels and artifacts', () => {
  const generateWith = (changes: Partial<MapRules>): World =>
    generateWorld({
      rules: { ...rules, ...changes },
      firstSeed: 1,
      townIds: ['town-a', 'town-b'],
      unitStrength,
      artifactTypes,
    }).world

  it.each([
    [
      'high piles',
      { resourcePiles: 'high', guardedObjects: 'normal' },
      { gold: 2, wood: 2, camp: 1, neutral: 1, town: 1, item: 2 },
      { gold: 4, wood: 2, camp: 1, neutral: 2, item: 4 },
    ],
    [
      'high camps',
      { resourcePiles: 'normal', guardedObjects: 'high' },
      { gold: 1, wood: 1, camp: 2, neutral: 2, town: 1, item: 2 },
      { gold: 2, wood: 1, camp: 2, neutral: 4, item: 4 },
    ],
    [
      'all low',
      { resourcePiles: 'low', guardedObjects: 'low' },
      { gold: 1, wood: 1, camp: 1, neutral: 1, town: 1, item: 2 },
      { gold: 1, wood: 1, camp: 1, neutral: 1, item: 4 },
    ],
  ] as const)('gives %s in every zone', (_, objectLevels, start, neutral) => {
    const world = generateWith({ objectLevels })

    expect(countsIn(world, 'start-a')).toEqual(start)
    expect(countsIn(world, 'start-b')).toEqual(start)
    expect(countsIn(world, 'neutral-1')).toEqual(neutral)
    expect(countsIn(world, 'neutral-2')).toEqual(neutral)
  })

  it.each([0, 8, 12])(
    'splits %i neutral-zone artifacts between the neutral zones',
    (artifacts) => {
      const world = generateWith({
        artifacts: { ...rules.artifacts, perNeutralZone: artifacts / 2 },
      })

      for (const zone of ['neutral-1', 'neutral-2'] as const) {
        expect(countsIn(world, zone).item ?? 0).toBe(artifacts / 2)
      }
      expect(countsIn(world, 'start-a').item).toBe(2)
      expect(countsIn(world, 'start-b').item).toBe(2)
      expect(Object.keys(world.objects).length).toBeGreaterThan(0)
    },
  )
})
