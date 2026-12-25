import { describe, expect, it } from 'vitest'
import {
  hexDistance,
  isInBounds,
  neighbours,
  sameHex,
  type HexCoord,
} from './hex-geometry.js'

const origin: HexCoord = { q: 3, r: 3 }

describe('hex geometry', () => {
  it('has six distinct neighbours at distance 1', () => {
    const around = neighbours(origin)
    expect(around).toHaveLength(6)
    for (const hex of around) {
      expect(hexDistance(origin, hex)).toBe(1)
    }
    const unique = new Set(around.map((hex) => `${hex.q},${hex.r}`))
    expect(unique.size).toBe(6)
  })

  it('measures the distance of two hexes two steps apart in a straight line', () => {
    expect(hexDistance(origin, { q: 5, r: 3 })).toBe(2)
  })

  it('measures diagonal distance correctly', () => {
    // A zig-zag of one step in q and one step in the other direction.
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2)
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -2 })).toBe(2)
    expect(hexDistance({ q: 0, r: 0 }, { q: 1, r: 1 })).toBe(2)
  })

  it('is symmetric and zero for the same hex', () => {
    const other: HexCoord = { q: 0, r: 7 }
    expect(hexDistance(origin, other)).toBe(hexDistance(other, origin))
    expect(hexDistance(origin, { ...origin })).toBe(0)
  })

  it('compares hexes by value', () => {
    expect(sameHex(origin, { q: 3, r: 3 })).toBe(true)
    expect(sameHex(origin, { q: 3, r: 4 })).toBe(false)
  })

  it('keeps coordinates inside a rhombus of the given size', () => {
    expect(isInBounds({ q: 0, r: 0 }, 8)).toBe(true)
    expect(isInBounds({ q: 7, r: 7 }, 8)).toBe(true)
    expect(isInBounds({ q: 8, r: 0 }, 8)).toBe(false)
    expect(isInBounds({ q: 0, r: -1 }, 8)).toBe(false)
  })
})
