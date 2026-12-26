import { describe, expect, it } from 'vitest'
import { generateWorld, type GeneratedWorld, type MapRules } from '../index.js'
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
    expect(() => generate(1, impossible)).toThrow(
      /No valid map found within 3 seeds; the last one failed: .*start zone guard/,
    )
  })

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
