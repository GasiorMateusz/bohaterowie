import type { Coord, Hero, PlayerView, TileView } from '@heroes/shared'
import {
  createEnemyHero,
  createFixtureView,
  createHero,
} from './fixture-view.js'

/**
 * Draws a small view as text, one character for each tile:
 * `.` free, `#` obstacle, `?` unknown, `$` Gold, `T` own town,
 * `1` and `2` own heroes, `E` enemy hero.
 * Without a `T`, the town is hidden in the last tile.
 */
export function sketchView(
  rows: readonly string[],
  options: { movement?: number; viewVersion?: number } = {},
): PlayerView {
  const cells = rows.flatMap((row, y) =>
    [...row].map((symbol, x) => ({ symbol, coord: { x, y } })),
  )
  const find = (symbol: string): Coord | undefined =>
    cells.find((cell) => cell.symbol === symbol)?.coord
  const heroes = ['1', '2'].map((symbol): Hero => {
    const position = find(symbol)
    const hero = createHero(
      `hero-${symbol}`,
      position ?? { x: 0, y: 0 },
      options.movement ?? 8,
    )
    return position === undefined
      ? { ...hero, status: 'available', position: null, movementRemaining: 0 }
      : hero
  })
  const enemy = find('E')
  const base = createFixtureView({ viewVersion: options.viewVersion ?? 1 })
  const last = cells.at(-1)?.coord ?? { x: 0, y: 0 }
  return {
    ...base,
    tiles: cells.map(({ symbol, coord }) => sketchTile(symbol, coord)),
    ownPlayer: {
      ...base.ownPlayer,
      heroes,
      town: { ...base.ownPlayer.town, position: find('T') ?? last },
    },
    visibleEnemies:
      enemy === undefined
        ? []
        : [{ playerId: 'player-2', heroes: [createEnemyHero('enemy', enemy)] }],
  }
}

function sketchTile(symbol: string, coord: Coord): TileView {
  if (symbol === '?') return { coord, visibility: 'unknown' }
  return {
    coord,
    visibility: 'visible',
    terrain: symbol === '#' ? 'mountain' : 'grass',
    blocked: symbol === '#',
    ...(symbol === '$'
      ? {
          visibleObject: {
            kind: 'resource' as const,
            resource: 'gold' as const,
            amount: 5,
            collected: false,
          },
        }
      : {}),
  }
}
