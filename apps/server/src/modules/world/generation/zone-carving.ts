import type { Coord } from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'
import { indexOf, neighbours } from './grid.js'

/** Marks a cell that no zone has claimed. */
export const unclaimed = -1

export interface CarvingPlan {
  size: number
  /** One starting cell per zone, in layout order. */
  seeds: readonly Coord[]
  /** Zones grow in proportion to these weights. */
  weights: readonly number[]
}

interface Grower {
  index: number
  weight: number
  count: number
  /** Cells that may be claimed next; entries go stale and are dropped lazily. */
  frontier: number[]
}

/**
 * Grows every zone from its seed, one cell at a time, until no zone can grow.
 * A zone grows only into cells next to its own cells, so it stays one connected
 * area. A cell may join a zone only if none of its eight neighbours belongs to
 * another zone; so two zones never touch, and every cell left unclaimed lies
 * between zones or at their edges and becomes a barrier.
 *
 * Returns the zone index of each cell, row by row, or `unclaimed`.
 */
export function carveZones(
  random: RandomSource,
  { size, seeds, weights }: CarvingPlan,
): number[] {
  const owner = new Array<number>(size * size).fill(unclaimed)
  const growers: Grower[] = weights.map((weight, index) => ({
    index,
    weight,
    count: 0,
    frontier: [],
  }))

  function claim(grower: Grower, cell: number): void {
    owner[cell] = grower.index
    grower.count += 1
    for (const next of neighbours(size, cell, { diagonals: false })) {
      if (owner[next] === unclaimed) {
        grower.frontier.push(next)
      }
    }
  }

  function touchesOtherZone(grower: Grower, cell: number): boolean {
    return neighbours(size, cell, { diagonals: true }).some((next) => {
      const other = owner[next]
      return other !== unclaimed && other !== grower.index
    })
  }

  /** A random claimable cell and its position in the frontier, or null. */
  function nextCell(grower: Grower): { cell: number; position: number } | null {
    while (grower.frontier.length > 0) {
      const position = random.integer(0, grower.frontier.length - 1)
      const cell = grower.frontier[position]
      if (cell === undefined) {
        return null
      }
      if (owner[cell] === unclaimed && !touchesOtherZone(grower, cell)) {
        return { cell, position }
      }
      removeAt(grower.frontier, position)
    }
    return null
  }

  seeds.forEach((seed, index) => {
    const grower = growers[index]
    if (grower === undefined) {
      throw new Error(`No weight for zone ${index}`)
    }
    claim(grower, indexOf(size, seed))
  })

  for (;;) {
    let chosen: { grower: Grower; cell: number; position: number } | null = null
    for (const grower of growers) {
      const next = nextCell(grower)
      // The lowest share of its weight grows first; ties go to the lower index.
      if (
        next !== null &&
        (chosen === null ||
          grower.count / grower.weight <
            chosen.grower.count / chosen.grower.weight)
      ) {
        chosen = { grower, ...next }
      }
    }
    if (chosen === null) {
      return owner
    }
    removeAt(chosen.grower.frontier, chosen.position)
    claim(chosen.grower, chosen.cell)
  }
}

function removeAt(values: number[], position: number): void {
  const last = values.pop()
  if (last !== undefined && position < values.length) {
    values[position] = last
  }
}
