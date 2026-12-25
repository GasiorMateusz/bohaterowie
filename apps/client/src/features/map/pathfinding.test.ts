import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { sketchView } from '../../dev/sketch-view.js'
import { findRange } from './pathfinding.js'

describe('findRange', () => {
  const range = (rows: string[], movement: number) =>
    findRange(sketchView(rows, { movement }), 'hero-1')
      .map(({ x, y }: Coord) => `${x},${y}`)
      .sort()

  it('contains the tiles within the remaining movement', () => {
    expect(range(['1...', '#..T'], 1)).toEqual(['1,0', '1,1'])
    expect(range(['1...', '#..T'], 0)).toEqual([])
  })

  it('includes an object but nothing that lies behind it', () => {
    expect(range(['1$..', '###T'], 3)).toEqual(['1,0'])
  })
})
