import { describe, expect, it } from 'vitest'
import {
  mountainTextureKey,
  tileTextureKeys,
  tileVariantIndex,
} from './map-assets.js'

describe('mountain tiles', () => {
  it('uses the lone mountain tile when no side touches another', () => {
    expect(mountainTextureKey(0)).toBe('tile-obstacle')
    expect(tileTextureKeys('obstacle')).toEqual(['tile-obstacle'])
  })

  it('picks the tile whose sides match the touching neighbours', () => {
    expect(mountainTextureKey(2 | 4)).toBe('tile-obstacle_6')
    expect(mountainTextureKey(15)).toBe('tile-obstacle_15')
  })
})

describe('tile variants', () => {
  it('lists every variant of a look in order', () => {
    expect(tileTextureKeys('ground')).toEqual([
      'tile-ground',
      'tile-ground_1',
      'tile-ground_2',
    ])
    expect(tileTextureKeys('forest')).toEqual(['tile-forest'])
  })

  it('picks the same variant for the same tile', () => {
    const coord = { x: 7, y: 12 }
    expect(tileVariantIndex(coord, 3)).toBe(tileVariantIndex({ ...coord }, 3))
  })

  it('stays within the variant range and uses every variant on a map', () => {
    const used = new Set<number>()
    for (let x = 0; x < 20; x++) {
      for (let y = 0; y < 20; y++) {
        const index = tileVariantIndex({ x, y }, 3)
        expect(index).toBeGreaterThanOrEqual(0)
        expect(index).toBeLessThan(3)
        used.add(index)
      }
    }
    expect([...used].sort()).toEqual([0, 1, 2])
  })
})
