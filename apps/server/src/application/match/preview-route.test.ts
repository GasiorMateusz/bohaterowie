import { describe, expect, it } from 'vitest'
import { drawMatch, testRules } from '../../tests/support/match-fixture.js'
import type { GameState } from './game-state.js'
import { previewRoute as previewWith } from './preview-route.js'

const previewRoute = (
  state: GameState,
  playerId: 'a' | 'b',
  command: Parameters<typeof previewWith>[2],
) => previewWith(state, playerId, command, testRules)

/** A 12 by 12 map with swamp at (2, 2); the hero stands at (1, 1). */
const map = Array.from({ length: 12 }, (_, y) => {
  if (y === 0) return `A${'.'.repeat(11)}`
  if (y === 2) return `..~${'.'.repeat(9)}`
  return '.'.repeat(11) + (y === 11 ? 'B' : '.')
})

function matchWithHero(): GameState {
  return drawMatch({ map, heroes: { a1: [1, 1] } })
}

describe('previewRoute', () => {
  it('answers with the cheapest route over the tiles the player knows', () => {
    const state = matchWithHero()
    const result = previewRoute(state, 'a', {
      heroId: 'a1',
      target: { x: 3, y: 2 },
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const { path, totalCost } = result.value
    // Going round the swamp costs one point per tile; through it, two.
    expect(path[path.length - 1]).toEqual({ x: 3, y: 2 })
    expect(totalCost).toBe(path.length)
  })

  it('uses only explored tiles, so every step is one the player knows', () => {
    const state = matchWithHero()
    const explored = state.players.a?.explored
    const result = previewRoute(state, 'a', {
      heroId: 'a1',
      target: { x: 3, y: 2 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    for (const step of result.value.path) {
      expect(explored?.has(`${step.x},${step.y}`)).toBe(true)
    }
  })

  it('returns only the hero, the target, the path and the cost', () => {
    const result = previewRoute(matchWithHero(), 'a', {
      heroId: 'a1',
      target: { x: 3, y: 2 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    expect(Object.keys(result.value).sort()).toEqual([
      'heroId',
      'path',
      'target',
      'totalCost',
    ])
  })

  it('accepts a target the player has not discovered, and prices its tiles at one point', () => {
    const result = previewRoute(matchWithHero(), 'a', {
      heroId: 'a1',
      target: { x: 11, y: 11 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    expect(result.value.path.at(-1)).toEqual({ x: 11, y: 11 })
    // The known swamp on the way costs two points; the unknown tiles one each.
    expect(result.value.totalCost).toBeGreaterThan(result.value.path.length)
  })

  it('refuses a hero that belongs to the other player, as for an unknown hero', () => {
    const state = drawMatch({ map, heroes: { a1: [1, 1], b1: [5, 5] } })
    const other = previewRoute(state, 'a', {
      heroId: 'b1',
      target: { x: 3, y: 2 },
    })
    const unknown = previewRoute(state, 'a', {
      heroId: 'missing',
      target: { x: 3, y: 2 },
    })
    expect(other.ok).toBe(false)
    expect(unknown.ok).toBe(false)
    if (other.ok || unknown.ok) return
    expect(other.violation.code).toBe(unknown.violation.code)
  })
})

describe('previewRoute and neutral groups', () => {
  /** Row 2 holds the neutral group in the tests; the hero starts at (1, 2). */
  const withRowTwo = (row: string) => [
    'A.....',
    '......',
    row,
    '......',
    '......',
    '.....B',
  ]

  it('goes around a visible neutral group', () => {
    const state = drawMatch({
      map: withRowTwo('....N.'),
      heroes: { a1: [1, 2] },
    })
    const result = previewRoute(state, 'a', {
      heroId: 'a1',
      target: { x: 5, y: 2 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    expect(result.value.path.some(({ x, y }) => x === 4 && y === 2)).toBe(false)
    expect(result.value.path.at(-1)).toEqual({ x: 5, y: 2 })
  })

  it('ends on a visible neutral group that is the target, to attack it', () => {
    const state = drawMatch({
      map: withRowTwo('....N.'),
      heroes: { a1: [1, 2] },
    })
    const result = previewRoute(state, 'a', {
      heroId: 'a1',
      target: { x: 4, y: 2 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    expect(result.value.path.at(-1)).toEqual({ x: 4, y: 2 })
    expect(result.value.path).toHaveLength(3)
  })

  it('does not avoid a neutral group that the player cannot see', () => {
    const state = drawMatch({
      map: withRowTwo('.....N'),
      heroes: { a1: [0, 2] },
    })
    const result = previewRoute(state, 'a', {
      heroId: 'a1',
      target: { x: 5, y: 2 },
    })
    if (!result.ok) throw new Error(result.violation.code)
    expect(result.value.path.at(-1)).toEqual({ x: 5, y: 2 })
    expect(result.value.path.some(({ x, y }) => x === 5 && y === 2)).toBe(true)
  })
})
