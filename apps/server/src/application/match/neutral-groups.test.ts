import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  path,
  testRules,
} from '../../tests/support/match-fixture.js'
import { startRoute } from './start-route.js'

/** Row 2 holds the neutral group; the hero starts at (0, 2). */
const map = ['A.....', '......', '.N....', '......', '......', '.....B']

describe('startRoute and visible neutral groups', () => {
  it('refuses a route that passes a visible neutral group', () => {
    const state = drawMatch({ map, heroes: { a1: [0, 2] } })
    const result = startRoute(
      state,
      'a',
      {
        type: 'hero.move',
        heroId: 'a1',
        path: path([1, 2], [2, 2]),
      },
      testRules,
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.violation.code).toBe('INVALID_PATH')
  })

  it('accepts a route that attacks the neutral group as its last step', () => {
    const state = drawMatch({ map, heroes: { a1: [0, 2] } })
    const result = startRoute(
      state,
      'a',
      { type: 'hero.move', heroId: 'a1', path: path([1, 2]) },
      testRules,
    )
    expect(result.ok).toBe(true)
  })
})
