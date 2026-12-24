import type { Coord, HeroId, PlayerView } from '@heroes/shared'

export interface Route {
  /** Starts with the first step and ends at the target. */
  path: Coord[]
  /**
   * How many steps the hero is expected to take this turn. Undiscovered
   * obstacles and enemies can stop it earlier.
   */
  reachable: number
}

/** What one player knows about the board, as needed to plan for one hero. */
interface Board {
  width: number
  height: number
  /** Known obstacles, and own heroes, which stop a step without any effect. */
  closed: ReadonlySet<number>
  /** The server ends a route on these tiles: visible objects and enemies. */
  ending: ReadonlySet<number>
}

/**
 * The costs are ordered: a route avoids tiles that would end it at any price,
 * then takes the fewest steps, then stays close to the straight line.
 */
const endingTileCost = 1e9
const stepCost = 1e6

/** Null when every known way is blocked or the target is the hero's own tile. */
export function findRoute(
  view: PlayerView,
  heroId: HeroId,
  target: Coord,
): Route | null {
  const hero = view.ownPlayer.heroes.find(({ id }) => id === heroId)
  if (!hero?.position) return null
  const board = readBoard(view, heroId)
  const from = hero.position
  if (!isInside(board, target) || isSame(from, target)) return null

  const path = shortestPath(board, from, target)
  if (path === null) return null
  const endsAt = path.findIndex((step) =>
    board.ending.has(indexOf(board, step)),
  )
  return {
    path,
    reachable: Math.min(
      hero.movementRemaining,
      endsAt === -1 ? path.length : endsAt + 1,
    ),
  }
}

/** All tiles that the hero can expect to reach this turn. */
export function findRange(view: PlayerView, heroId: HeroId): Coord[] {
  const hero = view.ownPlayer.heroes.find(({ id }) => id === heroId)
  if (!hero?.position) return []
  const board = readBoard(view, heroId)
  const seen = new Set([indexOf(board, hero.position)])
  const range: Coord[] = []
  let frontier = [hero.position]
  for (let step = 0; step < hero.movementRemaining; step += 1) {
    const next: Coord[] = []
    for (const coord of frontier.flatMap((tile) => neighbours(board, tile))) {
      const index = indexOf(board, coord)
      if (seen.has(index)) continue
      seen.add(index)
      range.push(coord)
      if (!board.ending.has(index)) next.push(coord)
    }
    frontier = next
  }
  return range
}

function readBoard(view: PlayerView, heroId: HeroId): Board {
  const last = view.tiles.at(-1)
  const size = {
    width: last === undefined ? 0 : last.coord.x + 1,
    height: last === undefined ? 0 : last.coord.y + 1,
  }
  const closed = new Set<number>()
  const ending = new Set([indexOf(size, view.ownPlayer.town.position)])
  for (const { coord, blocked, visibleObject } of view.tiles) {
    if (blocked === true) closed.add(indexOf(size, coord))
    if (visibleObject !== undefined) ending.add(indexOf(size, coord))
  }
  for (const { id, position } of view.ownPlayer.heroes) {
    if (id !== heroId && position) closed.add(indexOf(size, position))
  }
  for (const enemy of view.visibleEnemies) {
    for (const { position } of enemy.heroes) ending.add(indexOf(size, position))
    if (enemy.town) ending.add(indexOf(size, enemy.town.position))
  }
  return { ...size, closed, ending }
}

function shortestPath(
  board: Board,
  from: Coord,
  target: Coord,
): Coord[] | null {
  const targetIndex = indexOf(board, target)
  const open = new Map([[indexOf(board, from), { coord: from, cost: 0 }]])
  const costs = new Map([[indexOf(board, from), 0]])
  const previous = new Map<number, Coord>()

  while (open.size > 0) {
    const [index, { coord, cost }] = cheapest(open)
    if (index === targetIndex) return trace(board, previous, from, target)
    open.delete(index)
    for (const next of neighbours(board, coord)) {
      const nextIndex = indexOf(board, next)
      const endsRouteEarly =
        nextIndex !== targetIndex && board.ending.has(nextIndex)
      const nextCost =
        cost +
        stepCost +
        (endsRouteEarly ? endingTileCost : 0) +
        distanceFromLine(next, from, target)
      if (nextCost >= (costs.get(nextIndex) ?? Infinity)) continue
      costs.set(nextIndex, nextCost)
      previous.set(nextIndex, coord)
      open.set(nextIndex, { coord: next, cost: nextCost })
    }
  }
  return null
}

function cheapest<Entry extends { cost: number }>(
  open: ReadonlyMap<number, Entry>,
): [number, Entry] {
  return [...open].reduce((best, entry) =>
    entry[1].cost < best[1].cost ? entry : best,
  )
}

function trace(
  board: Board,
  previous: ReadonlyMap<number, Coord>,
  from: Coord,
  target: Coord,
): Coord[] {
  const path: Coord[] = []
  let current: Coord | undefined = target
  while (current !== undefined && !isSame(current, from)) {
    path.unshift(current)
    current = previous.get(indexOf(board, current))
  }
  return path
}

function neighbours(board: Board, { x, y }: Coord): Coord[] {
  return [-1, 0, 1]
    .flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: x + dx, y: y + dy })))
    .filter(
      (coord) =>
        !isSame(coord, { x, y }) &&
        isInside(board, coord) &&
        !board.closed.has(indexOf(board, coord)),
    )
}

function distanceFromLine(point: Coord, from: Coord, to: Coord): number {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const cross = (point.x - from.x) * dy - (point.y - from.y) * dx
  return Math.abs(cross) / Math.hypot(dx, dy)
}

function isInside(
  { width, height }: { width: number; height: number },
  { x, y }: Coord,
): boolean {
  return x >= 0 && y >= 0 && x < width && y < height
}

function indexOf({ width }: { width: number }, { x, y }: Coord): number {
  return y * width + x
}

function isSame(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y
}
