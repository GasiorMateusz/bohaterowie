import type { RandomSource } from '../../../kernel/index.js'
import { touchingZones } from './barriers.js'
import type { Attempt } from './attempt.js'
import { unclaimed } from './zone-carving.js'

/**
 * One passage cell per connection, in the same order. A passage is a barrier
 * cell that touches exactly the two zones it joins, so no third zone reaches
 * it. Among the candidates for a connection one is drawn at random.
 */
export function choosePassages(
  random: RandomSource,
  size: number,
  owner: readonly number[],
  connections: readonly (readonly [number, number])[],
  /** Names a connection for the failure reason, for example "start-a to neutral-1". */
  describe: (index: number) => string,
): Attempt<number[]> {
  const barriers = owner.flatMap((zone, cell) =>
    zone === unclaimed ? [cell] : [],
  )
  const touching = new Map(
    barriers.map((cell) => [cell, touchingZones(size, owner, cell)]),
  )
  const cells: number[] = []
  for (const [index, [zoneA, zoneB]] of connections.entries()) {
    const candidates = barriers.filter((cell) => {
      const zones = touching.get(cell)
      return (
        zones !== undefined &&
        zones.size === 2 &&
        zones.has(zoneA) &&
        zones.has(zoneB)
      )
    })
    if (candidates.length === 0) {
      return {
        ok: false,
        reason: `no barrier cell separates ${describe(index)}`,
      }
    }
    const cell = candidates[random.integer(0, candidates.length - 1)]
    if (cell === undefined) {
      throw new Error('A passage candidate was drawn outside the list')
    }
    cells.push(cell)
  }
  return { ok: true, value: cells }
}
