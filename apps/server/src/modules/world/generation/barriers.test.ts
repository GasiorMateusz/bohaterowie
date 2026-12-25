import { describe, expect, it } from 'vitest'
import { touchingZones } from './barriers.js'
import { indexOf } from './grid.js'
import { unclaimed } from './zone-carving.js'

/** Zone indices for a square grid written row by row; '.' is unclaimed. */
function owners(...rows: string[]): { size: number; owner: number[] } {
  const owner = rows.flatMap((row) =>
    [...row].map((symbol) => (symbol === '.' ? unclaimed : Number(symbol))),
  )
  return { size: rows.length, owner }
}

describe('touchingZones', () => {
  it('finds the zones on the orthogonal and diagonal sides of a barrier', () => {
    const { size, owner } = owners('0.1', '...', '...')
    expect(
      [...touchingZones(size, owner, indexOf(size, { x: 1, y: 0 }))].sort(),
    ).toEqual([0, 1])
  })

  it('counts a zone that touches the barrier only at a corner', () => {
    // The centre cell touches zone 0 and zone 1 only through diagonal corners.
    const { size, owner } = owners('0..', '...', '..1')
    expect(
      [...touchingZones(size, owner, indexOf(size, { x: 1, y: 1 }))].sort(),
    ).toEqual([0, 1])
  })

  it('reports no zone for a cell away from every zone', () => {
    const { size, owner } = owners('0..', '...', '...')
    expect(touchingZones(size, owner, indexOf(size, { x: 2, y: 2 })).size).toBe(
      0,
    )
  })
})
