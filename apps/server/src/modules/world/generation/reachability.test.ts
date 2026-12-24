import { describe, expect, it } from 'vitest'
import { drawWorld } from '../world.test-support.js'
import { isEverythingReachable } from './reachability.js'

describe('isEverythingReachable', () => {
  it.each<[string, string[]]>([
    ['an open map', ['T..', '.C.', 'R.T']],
    ['a path that cuts corners between obstacles', ['T#.', '#.#', '.#T']],
    ['a path across resources and items', ['T#..', 'R#..', 'I#..', '.R.T']],
    ['adjacent guards with a separate way to each', ['T..', 'CN.', '..T']],
  ])('accepts %s', (_name, rows) => {
    expect(isEverythingReachable(drawWorld(...rows))).toBe(true)
  })

  it.each<[string, string[]]>([
    ['an object behind obstacles', ['T..T', '....', '..##', '..#R']],
    ['a town behind obstacles', ['T.#.', '..#.', '..#.', '..#T']],
    ['an object enclosed by guards', ['T..T', '....', '..CN', '..CR']],
    ['an object behind a guard', ['T..T', '....', '..##', '..CR']],
    ['a guard behind another guard', ['T..T', '....', '..##', '..CN']],
    ['an object behind the second town', ['T.TR', '####', '####', '####']],
    ['an object behind the first town', ['RT.T', '####', '####', '####']],
  ])('refuses %s', (_name, rows) => {
    expect(isEverythingReachable(drawWorld(...rows))).toBe(false)
  })
})
