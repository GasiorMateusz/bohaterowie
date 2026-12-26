import { describe, expect, it } from 'vitest'
import {
  generateWorld,
  MapGenerationError,
  type GeneratedWorld,
  type MapRules,
} from '../index.js'
import { deepFreeze } from '../world.test-support.js'
import {
  defaultArtifactTypes as artifactTypes,
  defaultMapRules,
  defaultUnitStrength as unitStrength,
} from '../../../tests/support/map-defaults.js'

const rules: MapRules = structuredClone(defaultMapRules)
const townIds = deepFreeze(['town-a', 'town-b'] as const)

function generate(
  firstSeed: number,
  changes: Partial<MapRules> = {},
): GeneratedWorld {
  return generateWorld({
    rules: { ...rules, ...changes },
    firstSeed,
    townIds,
    unitStrength,
    artifactTypes,
  })
}

/** FNV-1a: domain tests must not import `node:crypto`. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0
  }
  return hash
}

describe('generateWorld', () => {
  it('gives the same map for the same seed and configuration', () => {
    expect(generate(7)).toEqual(generate(7))
  })

  it('gives different zone borders and passages for different seeds', () => {
    const zonesOf = ({ world }: GeneratedWorld) =>
      world.tiles.flat().map((tile) => `${tile.zoneId}:${tile.terrain}`)
    expect(zonesOf(generate(7))).not.toEqual(zonesOf(generate(8)))
  })

  it('places the two towns in different start zones', () => {
    const { world, townPositions } = generate(11)
    const zones = townPositions.map(({ x, y }) => world.tiles[y]?.[x]?.zoneId)
    expect(zones).toEqual(expect.arrayContaining(['start-a', 'start-b']))
    expect(zones[0]).not.toBe(zones[1])
  })

  it('gives every tile its zone, biome and movement cost, or none for a barrier', () => {
    const { world } = generate(3)
    for (const tile of world.tiles.flat()) {
      if (tile.terrain === 'passage') {
        expect(tile).toMatchObject({
          zoneId: null,
          biome: null,
          movementCost: rules.passageMovementCost,
        })
      } else if (tile.zoneId === null) {
        expect(tile).toMatchObject({
          blocked: true,
          biome: null,
          movementCost: null,
        })
      } else if (tile.biome !== null) {
        expect(tile.movementCost).toBe(
          tile.blocked ? null : rules.biomes[tile.biome].movementCost,
        )
      }
    }
  })

  it('uses the same biome for both start zones', () => {
    const { world, townPositions } = generate(21)
    const biomes = townPositions.map(({ x, y }) => world.tiles[y]?.[x]?.biome)
    expect(biomes).toEqual(['grassland', 'grassland'])
  })

  it('moves on to the next seed when a seed produces no valid map', () => {
    const seeds = Array.from({ length: 20 }, (_, index) => index + 1)
    const used = seeds.map((seed) => generate(seed).seed)
    expect(used.some((seed, index) => seed !== seeds[index])).toBe(true)
  })

  it('reports an explicit error with the seed limit when no seed works', () => {
    // A passage guard weaker than every camp can never pass the final check.
    const impossible = {
      passageGuardStrength: { minimum: 5, maximum: 5 },
      maxSeeds: 3,
    }
    expect(() => generate(1, impossible)).toThrow(MapGenerationError)
    expect(() => generate(1, impossible)).toThrow(
      /No valid map found within 3 seeds; the last one failed: .*start zone guard/,
    )
  })

  // Recorded with the default artifacts of both zone kinds.
  it.each([
    [1, 36341200],
    [7, 91593402],
    [42, 1801291568],
  ])('gives the same default map as before for seed %i', (seed, expected) => {
    expect(hashOf(JSON.stringify(generate(seed)))).toBe(expected)
  })

  it.each([1, 2, 3, 4, 5])(
    'gives a map with all-low objects and no neutral-zone artifacts, from seed %i',
    (seed) => {
      const { items } = generate(seed, {
        objectLevels: { resourcePiles: 'low', guardedObjects: 'low' },
        artifacts: { perStartZone: 2, perNeutralZone: 0, campPercent: 0 },
      })
      // Only the two artifacts of each start zone are left.
      expect(items).toHaveLength(4)
    },
  )

  // Without clamping, rounding can push the share outside 25 to 35%, which then
  // fails every seed: at 35% on sizes like 26, at 25% on every odd size.
  it.each(
    Array.from({ length: 13 }, (_, index) => 20 + index).flatMap((size) => [
      [size, 25],
      [size, 35],
    ]),
  )(
    'gives a map of size %i with an obstacle share of %i%%',
    (size, obstaclePercent) => {
      const { world } = generate(1, { size, obstaclePercent })
      const blocked = world.tiles.flat().filter((tile) => tile.blocked).length
      expect(blocked).toBeGreaterThanOrEqual(Math.ceil(size ** 2 * 0.25))
      expect(blocked).toBeLessThanOrEqual(Math.floor(size ** 2 * 0.35))
    },
    30_000,
  )

  it('places four passages, one per connection, with one guard strength', () => {
    const { world } = generate(5)
    const passages = world.tiles
      .flat()
      .filter((tile) => tile.terrain === 'passage')
    expect(passages).toHaveLength(4)
    const strengths = passages.map((tile) => {
      const object =
        tile.objectId === undefined ? undefined : world.objects[tile.objectId]
      if (object?.kind !== 'neutral') throw new Error('A passage has no guard')
      return object.army.stacks.reduce(
        (sum, { unitTypeId, count }) =>
          sum + count * (unitStrength[unitTypeId] ?? 0),
        0,
      )
    })
    expect(new Set(strengths).size).toBe(1)
    const [strength = 0] = strengths
    expect(strength).toBeGreaterThanOrEqual(rules.passageGuardStrength.minimum)
    expect(strength).toBeLessThanOrEqual(rules.passageGuardStrength.maximum)
  })
})
