import type { Coord } from '@heroes/shared'
import {
  coordKey,
  tileAt,
  tilesWithin,
  type CellSet,
  type Tile,
  type World,
} from './model.js'

/** The steps of a route, the first one being the first tile entered. */
export interface RoutePath {
  /** The steps in order; the first one is the first tile entered, not the start. */
  path: Coord[]
}

/** The points that a hero may take for entering an unexplored tile. */
const unknownStepCost = 1

interface Entry {
  /** Steps from the start; the primary order of the search. */
  steps: number
  /** Sum of the distances of the tiles entered from the straight line. */
  deviation: number
  /** The order in which entries were added; settles equal routes. */
  order: number
  coord: Coord
}

/**
 * The shortest route in steps from `from` to `target`, avoiding known
 * obstacles. Among equally short routes, the one that stays closest to the
 * straight line wins, and then the fixed order of the search settles ties.
 *
 * An unexplored tile is assumed to be open. Its real obstacle, if any, only
 * shows when the hero reaches it, and the route then stops there (D4). Objects
 * and heroes are not considered here. The answer depends only on what the
 * player has explored.
 *
 * Returns null when the target is a known obstacle or no route reaches it.
 */
export function findShortestRoute(
  world: World,
  explored: CellSet,
  from: Coord,
  target: Coord,
  /** Tiles to go around, such as neutral groups; the target itself is allowed. */
  avoid: ReadonlySet<string> = new Set(),
): RoutePath | null {
  const targetTile = tileAt(world, target)
  if (targetTile === undefined || stepCostOf(targetTile, explored) === null) {
    return null
  }
  const targetKey = coordKey(target)

  const best = new Map<string, { steps: number; deviation: number }>([
    [coordKey(from), { steps: 0, deviation: 0 }],
  ])
  const previous = new Map<string, Coord>()
  const queue = new MinHeap()
  queue.push({ steps: 0, deviation: 0, order: 0, coord: from })
  let added = 1

  for (let entry = queue.pop(); entry !== undefined; entry = queue.pop()) {
    const key = coordKey(entry.coord)
    const known = best.get(key)
    if (known !== undefined && isWorse(known, entry)) continue
    if (key === targetKey) {
      return { path: pathTo(target, from, previous) }
    }
    for (const next of tilesWithin(world, entry.coord, 1)) {
      const nextKey = coordKey(next.coord)
      if (nextKey === key || stepCostOf(next, explored) === null) continue
      if (avoid.has(nextKey) && nextKey !== targetKey) continue
      const candidate = {
        steps: entry.steps + 1,
        deviation: entry.deviation + distanceFromLine(next.coord, from, target),
      }
      const current = best.get(nextKey)
      if (current !== undefined && !isWorse(current, candidate)) continue
      best.set(nextKey, candidate)
      previous.set(nextKey, entry.coord)
      added += 1
      queue.push({ ...candidate, order: added, coord: next.coord })
    }
  }
  return null
}

/** The points that the steps of a route take in total. */
export function routeCost(
  world: World,
  explored: CellSet,
  path: readonly Coord[],
): number {
  return path.reduce((sum, coord) => {
    const tile = tileAt(world, coord)
    const cost = tile === undefined ? null : stepCostOf(tile, explored)
    return sum + (cost ?? 0)
  }, 0)
}

/** Points for entering a tile; null when the known tile cannot be entered. */
function stepCostOf(tile: Tile, explored: CellSet): number | null {
  if (!explored.has(coordKey(tile.coord))) return unknownStepCost
  if (tile.blocked || tile.movementCost === null) return null
  return tile.movementCost
}

/** How far a point lies from the line through `from` and `to`, in tiles. */
function distanceFromLine(point: Coord, from: Coord, to: Coord): number {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dx === 0 && dy === 0) return 0
  const cross = (point.x - from.x) * dy - (point.y - from.y) * dx
  return Math.abs(cross) / Math.hypot(dx, dy)
}

function isWorse(
  a: { steps: number; deviation: number },
  b: { steps: number; deviation: number },
): boolean {
  if (a.steps !== b.steps) return a.steps > b.steps
  return a.deviation > b.deviation
}

function pathTo(
  target: Coord,
  from: Coord,
  previous: ReadonlyMap<string, Coord>,
): Coord[] {
  const path: Coord[] = []
  let current = target
  while (coordKey(current) !== coordKey(from)) {
    path.push(current)
    const before = previous.get(coordKey(current))
    if (before === undefined) {
      throw new Error('The route has a step without a predecessor')
    }
    current = before
  }
  return path.reverse()
}

/** A binary min-heap ordered by steps, then deviation, then insertion order. */
class MinHeap {
  private readonly items: Entry[] = []

  push(entry: Entry): void {
    const items = this.items
    items.push(entry)
    let index = items.length - 1
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      const child = items[index]
      const above = items[parent]
      if (
        child === undefined ||
        above === undefined ||
        !isLower(child, above)
      ) {
        return
      }
      items[index] = above
      items[parent] = child
      index = parent
    }
  }

  pop(): Entry | undefined {
    const items = this.items
    const top = items[0]
    const last = items.pop()
    if (top === undefined || last === undefined) return undefined
    if (items.length > 0) {
      items[0] = last
      this.sinkFrom(0)
    }
    return top
  }

  private sinkFrom(start: number): void {
    const items = this.items
    let index = start
    for (;;) {
      const left = index * 2 + 1
      const right = left + 1
      let smallest = index
      const candidates = [left, right].filter(
        (position) => position < items.length,
      )
      for (const position of candidates) {
        const challenger = items[position]
        const current = items[smallest]
        if (
          challenger !== undefined &&
          current !== undefined &&
          isLower(challenger, current)
        ) {
          smallest = position
        }
      }
      if (smallest === index) return
      const moving = items[index]
      const replacement = items[smallest]
      if (moving === undefined || replacement === undefined) return
      items[index] = replacement
      items[smallest] = moving
      index = smallest
    }
  }
}

function isLower(a: Entry, b: Entry): boolean {
  if (a.steps !== b.steps) return a.steps < b.steps
  if (a.deviation !== b.deviation) return a.deviation < b.deviation
  return a.order < b.order
}
