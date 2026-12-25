import { describe, expect, it } from 'vitest'
import { coordKey, distance } from './index.js'
import { drawWorld } from './world.test-support.js'

describe('coordKey', () => {
  it('differs for every tile, including swapped and multi-digit ones', () => {
    const coords = [
      { x: 1, y: 12 },
      { x: 11, y: 2 },
      { x: 12, y: 1 },
      { x: 2, y: 11 },
    ]
    expect(new Set(coords.map(coordKey)).size).toBe(4)
    expect(coordKey({ x: 1, y: 12 })).toBe(coordKey({ y: 12, x: 1 }))
  })
})

describe('distance', () => {
  it('counts a diagonal step as one', () => {
    expect(distance({ x: 2, y: 2 }, { x: 2, y: 2 })).toBe(0)
    expect(distance({ x: 2, y: 2 }, { x: 1, y: 3 })).toBe(1)
    expect(distance({ x: 0, y: 5 }, { x: 3, y: 1 })).toBe(4)
  })
})

describe('tile zone fields', () => {
  it('gives a barrier no zone, biome, or movement cost', () => {
    const [barrier, open] = drawWorld('#.').tiles[0] ?? []
    expect(barrier).toMatchObject({
      blocked: true,
      zoneId: null,
      biome: null,
      movementCost: null,
    })
    expect(open).toMatchObject({ blocked: false, movementCost: 1 })
  })
})
