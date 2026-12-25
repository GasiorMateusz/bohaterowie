import { isPassable, type Battlefield } from './battlefield.js'
import {
  hexDistance,
  neighbours,
  sameHex,
  type HexCoord,
} from './hex-geometry.js'

const keyOf = (hex: HexCoord) => `${hex.q},${hex.r}`

interface Visit {
  hex: HexCoord
  steps: number
  parent: string | null
}

/**
 * Breadth-first search over open hexes: passable, in bounds and not taken by
 * another stack. The start hex is always included.
 */
function search(
  field: Battlefield,
  occupied: readonly HexCoord[],
  from: HexCoord,
  budget: number,
): Map<string, Visit> {
  const isOpen = (hex: HexCoord) =>
    isPassable(field, hex) && !occupied.some((other) => sameHex(other, hex))
  const visits = new Map<string, Visit>([
    [keyOf(from), { hex: from, steps: 0, parent: null }],
  ])
  const queue: string[] = [keyOf(from)]
  // for...of sees entries pushed during the loop, which is the BFS frontier.
  for (const key of queue) {
    const current = visits.get(key)
    if (!current || current.steps >= budget) continue
    for (const next of neighbours(current.hex)) {
      const nextKey = keyOf(next)
      if (visits.has(nextKey) || !isOpen(next)) continue
      visits.set(nextKey, { hex: next, steps: current.steps + 1, parent: key })
      queue.push(nextKey)
    }
  }
  return visits
}

/** Hexes a stack can end on within its speed, excluding its start hex. */
export function reachableHexes(
  field: Battlefield,
  occupied: readonly HexCoord[],
  from: HexCoord,
  speed: number,
): HexCoord[] {
  return [...search(field, occupied, from, speed).values()]
    .filter((visit) => visit.steps > 0)
    .map((visit) => visit.hex)
}

/**
 * Checks a planned path step by step: each step is adjacent to the one
 * before, open, and the path stays within speed. Returns false otherwise.
 */
export function isValidPath(
  field: Battlefield,
  occupied: readonly HexCoord[],
  from: HexCoord,
  path: readonly HexCoord[],
  speed: number,
): boolean {
  if (path.length > speed) return false
  let previous = from
  for (const step of path) {
    if (hexDistance(previous, step) !== 1) return false
    if (!isPassable(field, step)) return false
    if (occupied.some((other) => sameHex(other, step))) return false
    previous = step
  }
  return true
}

/**
 * Shortest open path from `from` to any hex next to `target`, within `budget`
 * steps. Returns the steps (empty when `from` is already next to the target),
 * or null when no such path exists.
 */
export function pathNextTo(
  field: Battlefield,
  occupied: readonly HexCoord[],
  from: HexCoord,
  target: HexCoord,
  budget: number,
): HexCoord[] | null {
  if (hexDistance(from, target) === 1) return []
  const visits = search(field, occupied, from, budget)
  let best: Visit | null = null
  for (const visit of visits.values()) {
    if (visit.steps === 0 || hexDistance(visit.hex, target) !== 1) continue
    if (best === null || visit.steps < best.steps) best = visit
  }
  if (best === null) return null
  const steps: HexCoord[] = []
  let current: Visit | undefined = best
  while (current && current.parent !== null) {
    steps.unshift(current.hex)
    current = visits.get(current.parent)
  }
  return steps
}
