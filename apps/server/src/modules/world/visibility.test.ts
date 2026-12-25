import { describe, expect, it } from 'vitest'
import { coordKey, projectTiles, visibleCells } from './index.js'
import { at, drawWorld } from './world.test-support.js'

const keys = (...pairs: [number, number][]) =>
  new Set(at(...pairs).map(coordKey))

describe('visibleCells', () => {
  const world = drawWorld('.....', '.....', '..#..', '.....', '.....')

  it('covers a square of the given radius, including obstacles', () => {
    const cells = visibleCells(world, at([2, 2]), 1)
    expect(cells).toEqual(
      keys(
        [1, 1],
        [2, 1],
        [3, 1],
        [1, 2],
        [2, 2],
        [3, 2],
        [1, 3],
        [2, 3],
        [3, 3],
      ),
    )
  })

  it('clips at corners and edges', () => {
    expect(visibleCells(world, at([0, 0]), 1)).toEqual(
      keys([0, 0], [1, 0], [0, 1], [1, 1]),
    )
    expect(visibleCells(world, at([4, 4]), 1)).toEqual(
      keys([3, 3], [4, 3], [3, 4], [4, 4]),
    )
    expect(visibleCells(world, at([2, 0]), 1)).toEqual(
      keys([1, 0], [2, 0], [3, 0], [1, 1], [2, 1], [3, 1]),
    )
    expect(visibleCells(world, at([1, 3]), 9).size).toBe(25)
  })

  it('joins the areas of several heroes', () => {
    expect(visibleCells(world, at([0, 0], [1, 0]), 1)).toEqual(
      keys([0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]),
    )
  })

  it('is empty without heroes', () => {
    expect(visibleCells(world, [], 4).size).toBe(0)
  })
})

describe('projectTiles', () => {
  const world = drawWorld('R#', 'C.')

  it('shows only what each visibility state allows', () => {
    const tiles = projectTiles(world, keys([0, 0], [1, 0]), keys([0, 0]))
    // Strict, so that a key with an undefined value also fails.
    expect(tiles).toStrictEqual([
      {
        coord: { x: 0, y: 0 },
        visibility: 'visible',
        terrain: 'grassland',
        blocked: false,
        movementCost: 1,
        visibleObject: world.objects['R0,0'],
      },
      {
        coord: { x: 1, y: 0 },
        visibility: 'explored',
        terrain: 'mountain',
        blocked: true,
      },
      { coord: { x: 0, y: 1 }, visibility: 'unknown' },
      { coord: { x: 1, y: 1 }, visibility: 'unknown' },
    ])
  })

  it('omits the object key on a visible tile without an object', () => {
    const tile = projectTiles(world, keys([1, 1]), keys([1, 1]))[3]
    expect(tile).toStrictEqual({
      coord: { x: 1, y: 1 },
      visibility: 'visible',
      terrain: 'grassland',
      blocked: false,
      movementCost: 1,
    })
  })

  it('hides the object again after line of sight is lost', () => {
    const explored = keys([0, 1])
    expect(projectTiles(world, explored, explored)[2]).toHaveProperty(
      'visibleObject',
    )
    expect(projectTiles(world, explored, new Set())[2]).toStrictEqual({
      coord: { x: 0, y: 1 },
      visibility: 'explored',
      terrain: 'grassland',
      blocked: false,
      movementCost: 1,
    })
  })

  it('does not depend on anything outside explored and visible tiles', () => {
    const explored = keys([0, 0], [0, 1])
    const visible = keys([0, 0])
    // Differs in an unknown obstacle and in an object that is out of sight.
    const other = drawWorld('R.', 'N#')
    expect(projectTiles(other, explored, visible)).toStrictEqual(
      projectTiles(world, explored, visible),
    )
  })
})
