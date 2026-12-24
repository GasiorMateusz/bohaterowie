import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { sketchView } from '../../dev/sketch-view.js'
import { findRange, findRoute } from './pathfinding.js'

const steps = (path: readonly Coord[] | undefined) =>
  path?.map(({ x, y }) => `${x},${y}`).join(' ')

function route(rows: string[], x: number, y: number, movement = 8) {
  return findRoute(sketchView(rows, { movement }), 'hero-1', { x, y })
}

describe('findRoute', () => {
  it('walks straight and starts with the first step', () => {
    const found = route(['.....', '1....', '.....', '....T'], 3, 1)
    expect(steps(found?.path)).toBe('1,1 2,1 3,1')
    expect(found?.reachable).toBe(3)
  })

  it('uses diagonal steps at the same cost', () => {
    expect(steps(route(['1...', '....', '....', '...T'], 2, 2)?.path)).toBe(
      '1,1 2,2',
    )
  })

  it('stays close to the straight line among equally short routes', () => {
    const found = route(['.....', '.....', '1....', '.....', '....T'], 4, 2)
    expect(new Set(found?.path.map(({ y }) => y))).toEqual(new Set([2]))
  })

  it('goes around a known obstacle', () => {
    const found = route(['1#..', '.#..', '...T'], 2, 0)
    expect(steps(found?.path)).toBe('0,1 1,2 2,1 2,0')
  })

  it('passes diagonally between two obstacles', () => {
    expect(steps(route(['1#', '#.', '.T'], 1, 1)?.path)).toBe('1,1')
  })

  it('treats unknown tiles as passable', () => {
    expect(steps(route(['1??.', '###T'], 3, 0)?.path)).toBe('1,0 2,0 3,0')
  })

  it.each([
    ['an obstacle', 1, 0],
    ['a tile behind a closed wall', 2, 0],
    ['the own tile', 0, 0],
    ['a tile off the map', -1, 0],
    ['a tile below the map', 0, 2],
  ])('finds no route to %s', (_, x, y) => {
    expect(route(['1#.', '.#T'], x, y)).toBeNull()
  })

  it.each([
    ['an object', '$'],
    ['an enemy hero', 'E'],
    ['the own town', 'T'],
  ])('avoids %s on the way, even with a detour', (_, symbol) => {
    const found = route([`1${symbol}..`, '.##.', '....'], 2, 0)
    expect(steps(found?.path)).toBe('0,1 1,2 2,2 3,1 2,0')
  })

  it('ends on an object when that is the target', () => {
    const found = route(['1.$.', '...T'], 2, 0)
    expect(steps(found?.path)).toBe('1,0 2,0')
    expect(found?.reachable).toBe(2)
  })

  it('crosses an object only when there is no other way, and stops there', () => {
    const found = route(['1.$..', '####T'], 3, 0)
    expect(steps(found?.path)).toBe('1,0 2,0 3,0')
    expect(found?.reachable).toBe(2)
  })

  it('never goes through another own hero', () => {
    expect(route(['12.', '##T'], 2, 0)).toBeNull()
  })

  it('tells how far the movement of this turn reaches', () => {
    const found = route(['1.....', '.....T'], 5, 0, 2)
    expect(found?.path).toHaveLength(5)
    expect(found?.reachable).toBe(2)
  })
})

describe('findRange', () => {
  const range = (rows: string[], movement: number) =>
    findRange(sketchView(rows, { movement }), 'hero-1')
      .map(({ x, y }) => `${x},${y}`)
      .sort()

  it('contains the tiles within the remaining movement', () => {
    expect(range(['1...', '#..T'], 1)).toEqual(['1,0', '1,1'])
    expect(range(['1...', '#..T'], 0)).toEqual([])
  })

  it('includes an object but nothing that lies behind it', () => {
    expect(range(['1$..', '###T'], 3)).toEqual(['1,0'])
  })
})
