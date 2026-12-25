import { describe, expect, it } from 'vitest'
import { coordKey, type CellSet, type World } from './model.js'
import { findShortestRoute, routeCost } from './route-search.js'
import { drawWorld } from './world.test-support.js'

/** The same world with the movement cost of one tile changed. */
function withCost(world: World, x: number, y: number, cost: number): World {
  return {
    ...world,
    tiles: world.tiles.map((row) =>
      row.map((tile) =>
        tile.coord.x === x && tile.coord.y === y
          ? { ...tile, movementCost: cost }
          : tile,
      ),
    ),
  }
}

function explored(
  world: World,
  except: readonly [number, number][] = [],
): CellSet {
  const skipped = new Set(except.map(([x, y]) => coordKey({ x, y })))
  return new Set(
    world.tiles
      .flat()
      .map(({ coord }) => coordKey(coord))
      .filter((key) => !skipped.has(key)),
  )
}

const at = (path: readonly { x: number; y: number }[] | undefined) =>
  path?.map(({ x, y }) => `${x},${y}`).join(' ')

describe('findShortestRoute', () => {
  it('takes the fewest steps, diagonal steps included', () => {
    const open = drawWorld('....', '....', '....', '....')
    const quote = findShortestRoute(
      open,
      explored(open),
      { x: 0, y: 0 },
      { x: 3, y: 1 },
    )
    expect(quote?.path).toHaveLength(3)
    expect(quote?.path.at(-1)).toEqual({ x: 3, y: 1 })
  })

  it('stays on the straight line among equally short routes', () => {
    const open = drawWorld('.....', '.....')
    const quote = findShortestRoute(
      open,
      explored(open),
      { x: 0, y: 0 },
      { x: 4, y: 0 },
    )
    expect(at(quote?.path)).toBe('1,0 2,0 3,0 4,0')
  })

  it('goes around a known obstacle, even when that is longer', () => {
    const walled = drawWorld('.#...', '.#...', '.....')
    const quote = findShortestRoute(
      walled,
      explored(walled),
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    )
    expect(quote?.path).toHaveLength(4)
    expect(
      quote?.path.some(({ x, y }) => x === 1 && (y === 0 || y === 1)),
    ).toBe(false)
  })

  it('assumes an undiscovered tile is open, and takes it when it is straight', () => {
    const walled = drawWorld('.#.', '.#.')
    const known = explored(walled, [
      [1, 0],
      [1, 1],
    ])
    const quote = findShortestRoute(
      walled,
      known,
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    )
    expect(at(quote?.path)).toBe('1,0 2,0')
  })

  it('reaches a target the player has not explored', () => {
    const open = drawWorld('...')
    const quote = findShortestRoute(
      open,
      explored(open, [[2, 0]]),
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    )
    expect(at(quote?.path)).toBe('1,0 2,0')
  })

  it('refuses a target that is an obstacle', () => {
    const walled = drawWorld('..#')
    expect(
      findShortestRoute(
        walled,
        explored(walled),
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ),
    ).toBeNull()
  })

  it('refuses a target that no route over known open tiles reaches', () => {
    const walled = drawWorld('.#.')
    expect(
      findShortestRoute(
        walled,
        explored(walled),
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ),
    ).toBeNull()
  })

  it('returns an empty route for the tile the hero already stands on', () => {
    const open = drawWorld('..')
    expect(
      findShortestRoute(open, explored(open), { x: 0, y: 0 }, { x: 0, y: 0 }),
    ).toEqual({ path: [] })
  })
})

describe('routeCost', () => {
  it('adds the costs of the tiles entered, unexplored ones at one point', () => {
    // The top row is expensive (cost 2), so the cheapest way across uses row 1.
    const costly = withCost(
      withCost(drawWorld('....', '....'), 1, 0, 2),
      2,
      0,
      2,
    )
    const known = explored(costly, [[3, 0]])
    const path = [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]
    expect(routeCost(costly, known, path)).toBe(2 + 2 + 1)
  })
})
