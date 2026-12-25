import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { checkStep, coordKey, validateRoute } from './index.js'
import { at, drawWorld } from './world.test-support.js'

const everything = new Set(
  Array.from({ length: 16 }, (_, index) =>
    coordKey({ x: index % 4, y: Math.floor(index / 4) }),
  ),
)
const nothing = new Set<string>()
const from = { x: 0, y: 0 }

describe('validateRoute', () => {
  const world = drawWorld('....', '.#..', '..C.', '....')

  it('accepts steps in all 8 directions', () => {
    const route = at(
      [1, 0],
      [2, 1],
      [2, 2],
      [1, 3],
      [0, 3],
      [0, 2],
      [1, 2],
      [2, 1],
      [1, 0],
      [0, 1],
    )
    expect(validateRoute(world, everything, from, route)).toEqual({
      ok: true,
      value: null,
    })
  })

  it.each<[string, Coord[]]>([
    ['an empty path', []],
    ['a first step of zero length', at([0, 0])],
    ['a later step of zero length', at([1, 0], [1, 0])],
    ['a jump of two tiles', at([2, 0])],
    ['a later jump of two tiles', at([1, 0], [2, 2])],
    ['a step off the top left', at([-1, -1])],
    ['a step off the right edge', at([1, 0], [2, 0], [3, 0], [4, 0])],
    ['a step off the bottom edge', at([0, 1], [0, 2], [0, 3], [0, 4])],
    ['a fractional coordinate', at([0.5, 0.5])],
    ['a coordinate that is not a number', at([Number.NaN, 1])],
    ['an infinite coordinate', at([0, Number.POSITIVE_INFINITY])],
    ['an explored obstacle', at([1, 1])],
    ['an explored obstacle on a later step', at([1, 0], [1, 1], [1, 2])],
  ])('rejects %s', (_name, path) => {
    expect(validateRoute(world, everything, from, path)).toMatchObject({
      ok: false,
      violation: { code: 'INVALID_PATH' },
    })
  })

  it.each<[string, Coord[]]>([
    ['valid', at([1, 1], [2, 2])],
    ['invalid after the obstacle', at([1, 1], [3, 3])],
  ])(
    'gives the same result with and without a hidden obstacle on a route that is %s',
    (_name, path) => {
      const open = drawWorld('....', '....', '..C.', '....')
      const exploredElsewhere = new Set(everything)
      exploredElsewhere.delete(coordKey({ x: 1, y: 1 }))
      for (const explored of [nothing, exploredElsewhere]) {
        expect(validateRoute(world, explored, from, path)).toEqual(
          validateRoute(open, explored, from, path),
        )
      }
    },
  )

  it('accepts an unexplored obstacle', () => {
    expect(validateRoute(world, nothing, from, at([1, 1])).ok).toBe(true)
  })

  it('accepts a route through an object', () => {
    const path = at([1, 0], [2, 1], [2, 2], [3, 3])
    expect(validateRoute(world, everything, from, path).ok).toBe(true)
  })

  it('accepts a diagonal step between two blocked tiles', () => {
    const corner = drawWorld('.#', '#.')
    expect(validateRoute(corner, everything, from, at([1, 1])).ok).toBe(true)
  })
})

describe('checkStep', () => {
  const world = drawWorld('T.', '#R')
  const heroes = new Map([[coordKey({ x: 0, y: 0 }), 'hero-1']])

  it('is blocked by an obstacle and by the edge of the map', () => {
    for (const target of at([0, 1], [-1, 0], [0, -1], [2, 0], [0, 2])) {
      expect(checkStep(world, target, heroes)).toEqual({ kind: 'blocked' })
    }
  })

  it('reports a hero rather than the town on the same tile', () => {
    expect(checkStep(world, { x: 0, y: 0 }, heroes)).toEqual({
      kind: 'occupied',
      heroId: 'hero-1',
      cost: 1,
    })
  })

  it('reports a free tile without an object', () => {
    expect(checkStep(world, { x: 1, y: 0 }, heroes)).toEqual({
      kind: 'free',
      cost: 1,
      object: null,
    })
  })

  it('reports a free tile with its object', () => {
    expect(checkStep(world, { x: 1, y: 1 }, heroes)).toEqual({
      kind: 'free',
      cost: 1,
      object: { id: 'R1,1', value: world.objects['R1,1'] },
    })
    expect(checkStep(world, { x: 0, y: 0 }, new Map())).toMatchObject({
      kind: 'free',
      object: { id: 'T0,0' },
    })
  })
})
