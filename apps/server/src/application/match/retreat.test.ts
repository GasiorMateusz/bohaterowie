import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  cellsAround,
  deepFreeze,
  drawMatch,
  path,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { advance, move, nextTurn } from '../../tests/support/play-match.js'
import { createRandom, parseRandomState } from '../../kernel/index.js'
import { loseHero, retreatHero } from './consequences.js'
import type { GameState } from './game-state.js'

const size = 14

/** An open map with the towns in two corners and symbols at some tiles. */
function mapWith(symbols: Record<string, string> = {}): string[] {
  const all: Record<string, string> = { '0,0': 'A', '13,13': 'B', ...symbols }
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => all[`${x},${y}`] ?? '.').join(''),
  )
}

/** a1 stands at `at` after walking the trail, oldest tile first. */
function match(
  at: [number, number],
  trail: Coord[] = [],
  symbols: Record<string, string> = {},
  others: Record<string, [number, number]> = {},
): GameState {
  const state = drawMatch({
    map: mapWith(symbols),
    heroes: { a1: at, b1: [12, 1], ...others },
    movement: 3,
  })
  return deepFreeze({ ...state, trails: { a1: trail } })
}

function retreat(
  state: GameState,
  side: 'attacker' | 'defender',
  rngState = state.rngState,
): GameState {
  return retreatHero(deepFreeze({ ...state, rngState }), 'a1', side, testRules)
}

const positionOf = (state: GameState) => state.heroes.a1?.position

const seeds = Array.from({ length: 40 }, (_, seed) =>
  (seed + 1).toString(16).padStart(8, '0'),
)

/** Where the hero ends up over many random directions. */
function ends(state: GameState): Coord[] {
  return seeds.map((seed) => {
    const position = positionOf(retreat(state, 'defender', seed))
    if (!position) throw new Error('the hero left the board')
    return position
  })
}

describe('a retreating attacker', () => {
  const trail = path([1, 5], [2, 5], [3, 5], [4, 5], [5, 5])

  it('walks its trail back by 4 movement points', () => {
    const start = match([6, 5], trail)
    const after = retreat(start, 'attacker')
    expect(positionOf(after)).toEqual({ x: 2, y: 5 })
    expect(after.trails.a1).toEqual(path([1, 5]))
    expect(after.heroes.a1?.movementRemaining).toBe(3)
    expect(after.rngState).toBe(start.rngState)
  })

  it('pays the entry cost of each tile and never exceeds 4', () => {
    // Back over swamp (2), grassland (1), swamp (2): the third is too far.
    const start = match([6, 5], trail, { '5,5': '~', '3,5': '~' })
    expect(positionOf(retreat(start, 'attacker'))).toEqual({ x: 4, y: 5 })
  })

  it('goes as far as a short trail leads', () => {
    const after = retreat(match([6, 5], path([5, 5])), 'attacker')
    expect(positionOf(after)).toEqual({ x: 5, y: 5 })
    expect(after.trails.a1).toEqual([])
  })

  it.each([
    ['a map object', { '3,5': 'R' }, {}],
    ['an obstacle', { '3,5': '#' }, {}],
    ['a hero', {}, { b2: [3, 5] as [number, number] }],
  ])('stops before %s', (_case, symbols, others) => {
    const after = retreat(match([6, 5], trail, symbols, others), 'attacker')
    expect(positionOf(after)).toEqual({ x: 4, y: 5 })
    expect(after.trails.a1).toEqual(path([1, 5], [2, 5], [3, 5]))
  })

  it('explores around the tiles that it passes', () => {
    const after = retreat(match([6, 5], trail), 'attacker')
    for (const cell of cellsAround(size, 4, [2, 5])) {
      expect(after.players.a?.explored.has(cell)).toBe(true)
    }
  })
})

describe('a retreat in a random direction', () => {
  it.each([
    ['a defender, although it walked earlier', 'defender' as const, [[6, 7]]],
    ['an attacker that did not move', 'attacker' as const, []],
  ])('takes %s 4 steps in a straight line', (_case, side, walked) => {
    const start = match(
      [7, 7],
      walked.map(([x = 0, y = 0]) => ({ x, y })),
    )
    const after = retreat(start, side)
    const position = positionOf(after)
    if (!position) throw new Error('the hero left the board')
    const dx = Math.abs(position.x - 7)
    const dy = Math.abs(position.y - 7)
    expect(Math.max(dx, dy)).toBe(4)
    expect([0, 4]).toContain(Math.min(dx, dy))
    expect(after.rngState).not.toBe(start.rngState)
    expect(after.trails.a1).toEqual([])
    expect(after.heroes.a1?.movementRemaining).toBe(3)
  })

  it('gives the same result for the same random state', () => {
    const start = match([7, 7])
    expect(retreat(start, 'defender')).toEqual(retreat(start, 'defender'))
    expect(new Set(ends(start).map(({ x, y }) => `${x},${y}`)).size).toBe(8)
  })

  it('stops at the map edge', () => {
    for (const { x, y } of ends(match([13, 0]))) {
      expect(x >= 0 && x < size && y >= 0 && y < size).toBe(true)
    }
  })

  it('stops before obstacles, objects, and heroes', () => {
    const ring = match(
      [7, 7],
      [],
      { '5,5': '#', '7,5': '#', '9,5': 'R', '5,7': 'R', '9,7': '#' },
      { b2: [5, 9], b3: [7, 9], b4: [9, 9] },
    )
    for (const { x, y } of ends(ring)) {
      expect(Math.max(Math.abs(x - 7), Math.abs(y - 7))).toBe(1)
    }
  })

  it('draws a blocked direction again, up to 3 times', () => {
    // Every neighbour is blocked but the one to the east, the fifth direction.
    const walls = Object.fromEntries(
      ['6,6', '7,6', '8,6', '6,7', '6,8', '7,8', '8,8'].map((tile) => [
        tile,
        '#',
      ]),
    )
    const start = match([7, 7], [], walls)
    const expected = seeds.map((seed) => {
      const random = createRandom(parseRandomState(seed))
      const draws = Array.from({ length: 4 }, () => random.integer(0, 7))
      return draws.includes(4) ? { x: 11, y: 7 } : { x: 7, y: 7 }
    })
    expect(ends(start)).toEqual(expected)
    expect(new Set(expected.map(({ x }) => x)).size).toBe(2)
  })

  it('leaves a hero without a legal step where it stands', () => {
    const walls = Object.fromEntries(
      [6, 7, 8].flatMap((x) =>
        [6, 7, 8]
          .filter((y) => x !== 7 || y !== 7)
          .map((y) => [`${x},${y}`, '#']),
      ),
    )
    const after = retreat(match([7, 7], [], walls), 'defender')
    expect(positionOf(after)).toEqual({ x: 7, y: 7 })
  })
})

describe('the trail of a hero', () => {
  const start = drawMatch({
    map: mapWith(),
    heroes: { a1: [2, 5], b1: [12, 1] },
  })
  const walked = advance(move(start, 'a1', path([3, 5], [4, 5])), 2)

  it('holds the tiles left this turn, oldest first', () => {
    expect(walked.trails.a1).toEqual(path([2, 5], [3, 5]))
  })

  it('is cleared when the turn changes', () => {
    expect(nextTurn(walked).trails).toEqual({})
  })

  it('is cleared when the hero is defeated', () => {
    const hero = withHero(walked, 'a1', {}).heroes.a1
    if (!hero) throw new Error('no hero')
    expect(loseHero(walked, hero).trails.a1).toBeUndefined()
  })
})
