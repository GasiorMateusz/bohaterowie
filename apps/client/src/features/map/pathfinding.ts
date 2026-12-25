import type { Coord, HeroId, PlayerView } from '@heroes/shared'

/** What one player knows about the board, as needed to show a hero's range. */
interface Board {
  width: number
  height: number
  /** Known obstacles, and own heroes, which stop a step without any effect. */
  closed: ReadonlySet<number>
  /** The server ends a route on these tiles: visible objects and enemies. */
  ending: ReadonlySet<number>
}

/**
 * Tiles that the hero can reach by unit steps within its remaining movement.
 * This is only a hint: the server prices every route, so this ignores the
 * movement costs of tiles and is not used to accept or reject a route.
 */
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

/** Whether a tile lies on the board; the view lists every tile of the map. */
export function isOnMap(view: PlayerView, coord: Coord): boolean {
  return isInside(sizeOf(view), coord)
}

function sizeOf(view: PlayerView): { width: number; height: number } {
  const last = view.tiles.at(-1)
  return {
    width: last === undefined ? 0 : last.coord.x + 1,
    height: last === undefined ? 0 : last.coord.y + 1,
  }
}

function readBoard(view: PlayerView, heroId: HeroId): Board {
  const size = sizeOf(view)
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
