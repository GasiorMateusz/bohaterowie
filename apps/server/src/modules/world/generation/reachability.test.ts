import { describe, expect, it } from 'vitest'
import { coordKey } from '../model.js'
import { drawWorld } from '../world.test-support.js'
import { reachableCells } from './reachability.js'

function reaches(
  rows: string[],
  from: { x: number; y: number },
  to: { x: number; y: number },
  guardsStop: boolean,
): boolean {
  return reachableCells(drawWorld(...rows), from, { guardsStop }).has(
    coordKey(to),
  )
}

describe('reachableCells', () => {
  it('walks in all eight directions over open tiles', () => {
    expect(reaches(['T#', '.R'], { x: 0, y: 0 }, { x: 1, y: 1 }, true)).toBe(
      true,
    )
  })

  it('never enters a blocked tile', () => {
    expect(reaches(['T#R'], { x: 0, y: 0 }, { x: 2, y: 0 }, false)).toBe(false)
  })

  it('reaches a guard but does not walk past it when guards stop the walk', () => {
    const rows = ['TC.R']
    expect(reaches(rows, { x: 0, y: 0 }, { x: 1, y: 0 }, true)).toBe(true)
    expect(reaches(rows, { x: 0, y: 0 }, { x: 3, y: 0 }, true)).toBe(false)
  })

  it('walks past a guard once guards no longer stop the walk', () => {
    expect(reaches(['TC.R'], { x: 0, y: 0 }, { x: 3, y: 0 }, false)).toBe(true)
  })

  it('treats a neutral group, the passage guard, as a stop too', () => {
    expect(reaches(['TN.R'], { x: 0, y: 0 }, { x: 3, y: 0 }, true)).toBe(false)
  })

  it('walks past a resource pile and an item', () => {
    expect(reaches(['TRIR'], { x: 0, y: 0 }, { x: 3, y: 0 }, true)).toBe(true)
  })
})
