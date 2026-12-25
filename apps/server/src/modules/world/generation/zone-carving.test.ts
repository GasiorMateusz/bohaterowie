import { describe, expect, it } from 'vitest'
import { createRandom } from '../../../kernel/index.js'
import { indexOf, neighbours } from './grid.js'
import { carveZones, unclaimed } from './zone-carving.js'

const size = 20
const seeds = [
  { x: 2, y: 2 },
  { x: 17, y: 2 },
  { x: 17, y: 17 },
  { x: 2, y: 17 },
]

function carve(seed: number): number[] {
  return carveZones(createRandom(seed), {
    size,
    seeds,
    weights: [1, 1, 1, 1],
  })
}

describe('carveZones', () => {
  it.each([1, 2, 3, 4, 5])(
    'grows connected zones that never touch (seed %i)',
    (seed) => {
      const owner = carve(seed)
      seeds.forEach((seedCell, zone) => {
        expect(owner[indexOf(size, seedCell)]).toBe(zone)
      })
      for (let zone = 0; zone < seeds.length; zone += 1) {
        const cells = owner.flatMap((value, cell) =>
          value === zone ? [cell] : [],
        )
        expect(reachedFrom(cells[0] ?? 0, zone, owner)).toBe(cells.length)
      }
      owner.forEach((zone, cell) => {
        if (zone === unclaimed) return
        for (const next of neighbours(size, cell, { diagonals: true })) {
          const other = owner[next]
          expect(other === unclaimed || other === zone).toBe(true)
        }
      })
    },
  )

  it('gives the same zones for the same seed', () => {
    expect(carve(9)).toEqual(carve(9))
  })

  it('leaves a gap of unclaimed cells between two zones that grow toward each other', () => {
    const owner = carve(6)
    expect(owner.some((zone) => zone === unclaimed)).toBe(true)
  })
})

/** How many cells of one zone a walk over 4 neighbours reaches from `start`. */
function reachedFrom(
  start: number,
  zone: number,
  owner: readonly number[],
): number {
  const reached = new Set([start])
  const queue = [start]
  for (const cell of queue) {
    for (const next of neighbours(size, cell, { diagonals: false })) {
      if (owner[next] === zone && !reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
    }
  }
  return reached.size
}
