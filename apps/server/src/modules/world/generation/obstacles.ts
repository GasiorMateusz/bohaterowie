import type { RandomSource } from '../../../kernel/index.js'
import type { Attempt } from './attempt.js'
import { neighbours } from './grid.js'
import { shuffled } from './random-choice.js'
import { unclaimed } from './zone-carving.js'

/**
 * Picks `count` inner obstacles on zone cells, in random order, skipping the
 * reserved cells (towns and passages). A candidate is kept only when its zone
 * stays one connected area without it, so obstacles never cut a zone apart.
 */
export function placeObstacles(
  random: RandomSource,
  size: number,
  owner: readonly number[],
  reserved: ReadonlySet<number>,
  count: number,
): Attempt<number[]> {
  const candidates = shuffled(
    random,
    owner.flatMap((zone, cell) =>
      zone !== unclaimed && !reserved.has(cell) ? [cell] : [],
    ),
  )
  const blocked = new Set<number>()
  const placed: number[] = []
  for (const cell of candidates) {
    if (placed.length === count) break
    const zone = owner[cell]
    if (zone === undefined) continue
    blocked.add(cell)
    if (zoneStaysConnected(size, owner, blocked, zone)) {
      placed.push(cell)
    } else {
      blocked.delete(cell)
    }
  }
  return placed.length === count
    ? { ok: true, value: placed }
    : {
        ok: false,
        reason: `only ${placed.length} of ${count} inner obstacles fit inside zones`,
      }
}

/** Whether the zone's open cells form one area, joined through their eight neighbours. */
function zoneStaysConnected(
  size: number,
  owner: readonly number[],
  blocked: ReadonlySet<number>,
  zone: number,
): boolean {
  const open = owner.flatMap((value, cell) =>
    value === zone && !blocked.has(cell) ? [cell] : [],
  )
  const first = open[0]
  if (first === undefined) return false
  const reached = new Set([first])
  const queue = [first]
  for (const cell of queue) {
    for (const next of neighbours(size, cell, { diagonals: true })) {
      if (owner[next] === zone && !blocked.has(next) && !reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
    }
  }
  return reached.size === open.length
}
