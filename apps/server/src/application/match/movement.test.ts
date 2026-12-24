import type { Coord, GameErrorCode } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  deepFreeze,
  drawMatch,
  path,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import {
  advanceRoutes,
  executeCommand,
  type GameState,
  type MatchCommand,
} from './index.js'

const openMap = [
  'A.......',
  '........',
  '........',
  '........',
  '........',
  '........',
  '........',
  '.......B',
]

function execute(
  state: GameState,
  playerId: string,
  command: MatchCommand,
): GameState {
  const result = executeCommand(state, playerId, command, rules)
  if (!result.ok) throw new Error(result.violation.message)
  return deepFreeze(result.value.state)
}

/** Orders a route for the owner of the hero. */
function move(state: GameState, heroId: string, route: Coord[]): GameState {
  const owner = heroId.startsWith('a') ? 'a' : 'b'
  return execute(state, owner, { type: 'hero.move', heroId, path: route })
}

function ready(state: GameState, playerId: string): GameState {
  return execute(state, playerId, { type: 'turn.ready' })
}

function advance(state: GameState, ticks = 1): GameState {
  let current = state
  for (let tick = 0; tick < ticks; tick += 1) {
    current = deepFreeze(advanceRoutes(current, rules).state)
  }
  return current
}

function whereabouts(state: GameState, heroId: string) {
  const hero = state.heroes[heroId]
  const position = hero?.position
  return {
    at: position && [position.x, position.y],
    movement: hero?.movementRemaining,
    onTheWay: state.routeOrder.includes(heroId) && hero?.activePath !== null,
  }
}

const standing = (x: number, y: number, movement: number) => ({
  at: [x, y],
  movement,
  onTheWay: false,
})
const walking = (x: number, y: number, movement: number) => ({
  ...standing(x, y, movement),
  onTheWay: true,
})

describe('a route', () => {
  it('advances one step per tick and pays one point for any direction', () => {
    const start = drawMatch({ map: openMap, heroes: { a1: [1, 1] } })
    const route = path([2, 2], [3, 2], [3, 3])
    const ordered = move(start, 'a1', route)
    expect(ordered.heroes.a1?.activePath).toEqual(route)
    expect(whereabouts(ordered, 'a1')).toEqual(walking(1, 1, 8))

    const first = advance(ordered)
    expect(whereabouts(first, 'a1')).toEqual(walking(2, 2, 7))
    expect(first.heroes.a1?.activePath).toEqual(path([3, 2], [3, 3]))
    expect(whereabouts(advance(first), 'a1')).toEqual(walking(3, 2, 6))
    expect(whereabouts(advance(first, 2), 'a1')).toEqual(standing(3, 3, 5))
  })

  it('ends when the movement runs out', () => {
    const start = drawMatch({
      map: openMap,
      heroes: { a1: [1, 1] },
      movement: 2,
    })
    const tired = advance(
      move(start, 'a1', path([2, 1], [3, 1], [4, 1], [5, 1])),
      2,
    )
    expect(whereabouts(tired, 'a1')).toEqual(standing(3, 1, 0))
    expect(advance(tired)).toBe(tired)
  })

  it('stops at an obstacle that was hidden, without a cost', () => {
    const map = [...openMap]
    map[1] = '......#.'
    const start = drawMatch({ map, heroes: { a1: [1, 1] } })
    const route = path([2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1])
    const stopped = advance(move(start, 'a1', route), 5)
    expect(whereabouts(stopped, 'a1')).toEqual(standing(5, 1, 4))
  })

  it.each(['R', 'I'])('ends on a tile with an object (%s)', (object) => {
    const map = [...openMap]
    map[1] = `..${object}.....`
    const start = drawMatch({ map, heroes: { a1: [1, 1] } })
    const arrived = advance(move(start, 'a1', path([2, 1], [3, 1])))
    expect(whereabouts(arrived, 'a1')).toEqual(standing(2, 1, 7))
  })

  it('ends on the own town', () => {
    const start = drawMatch({ map: openMap, heroes: { a1: [1, 1] } })
    const arrived = advance(move(start, 'a1', path([0, 0], [1, 0])))
    expect(whereabouts(arrived, 'a1')).toEqual(standing(0, 0, 7))
  })

  it.each(['C', 'N', 'B'])(
    'stops safely in front of an enemy (%s)',
    (enemy) => {
      const map = openMap.map((row) =>
        enemy === 'B' ? row.replace('B', '.') : row,
      )
      map[1] = `..${enemy}.....`
      const start = drawMatch({ map, heroes: { a1: [1, 1] } })
      const stopped = advance(move(start, 'a1', path([2, 1], [3, 1])))
      expect(whereabouts(stopped, 'a1')).toMatchObject({
        at: [1, 1],
        onTheWay: false,
      })
    },
  )

  it('explores what the hero sees on the way', () => {
    const start = drawMatch({ map: openMap, heroes: { a1: [1, 1] } })
    const moved = advance(move(start, 'a1', path([2, 2])))
    expect(start.players.a?.explored.has('6,6')).toBe(false)
    expect(moved.players.a?.explored.has('6,6')).toBe(true)
    expect(moved.players.b).toBe(start.players.b)
  })
})

describe('routes in the same tick', () => {
  it.each([
    ['a1', 'b1'],
    ['b1', 'a1'],
  ])('lets %s, which was accepted first, take the tile', (first, second) => {
    const start = drawMatch({
      map: openMap,
      heroes: { a1: [2, 3], b1: [4, 3] },
    })
    const target = path([3, 3])
    const result = advance(move(move(start, first, target), second, target))
    expect(whereabouts(result, first)).toMatchObject({ at: [3, 3] })
    expect(whereabouts(result, second).at).not.toEqual([3, 3])
    expect(result.routeOrder).toEqual([])
  })

  it('never swaps two heroes', () => {
    const start = drawMatch({
      map: openMap,
      heroes: { a1: [2, 3], a2: [3, 3] },
    })
    const ordered = move(move(start, 'a1', path([3, 3])), 'a2', path([2, 3]))
    const result = advance(ordered)
    expect(whereabouts(result, 'a1')).toEqual(standing(2, 3, 8))
    // The first route has already ended, but its hero still holds the tile.
    expect(whereabouts(result, 'a2')).toEqual(standing(3, 3, 8))
  })

  it('lets a hero follow another one only when the leader moves first', () => {
    const start = drawMatch({
      map: openMap,
      heroes: { a1: [2, 3], a2: [3, 3] },
    })
    const leader = path([4, 3], [5, 3])
    const follower = path([3, 3], [4, 3])
    const inOrder = advance(move(move(start, 'a2', leader), 'a1', follower), 2)
    expect(whereabouts(inOrder, 'a1')).toEqual(standing(4, 3, 6))
    expect(whereabouts(inOrder, 'a2')).toEqual(standing(5, 3, 6))

    const reversed = advance(move(move(start, 'a1', follower), 'a2', leader))
    expect(whereabouts(reversed, 'a1')).toEqual(standing(2, 3, 8))
    expect(whereabouts(reversed, 'a2')).toEqual(walking(4, 3, 7))
  })
})

describe('a rejected command', () => {
  const start = drawMatch({
    map: ['A.......', '..#.....', ...openMap.slice(2)],
    heroes: { a1: [1, 1], a2: [1, 3], b1: [6, 6] },
  })
  const onTheWay = move(start, 'a1', path([1, 2], [2, 3]))
  const finished = ready(start, 'a')
  const exhausted = deepFreeze({
    ...start,
    heroes: {
      ...start.heroes,
      a1: { ...start.heroes.a1!, movementRemaining: 0 },
    },
  })
  const order = (heroId: string, route: Coord[]): MatchCommand => ({
    type: 'hero.move',
    heroId,
    path: route,
  })

  const cases: [string, GameState, MatchCommand, GameErrorCode][] = [
    ['an unknown hero', start, order('x', path([1, 2])), 'ILLEGAL_ACTION'],
    ['a prototype key', start, order('toString', []), 'ILLEGAL_ACTION'],
    ['an enemy hero', start, order('b1', path([6, 5])), 'ILLEGAL_ACTION'],
    ['a ready player', finished, order('a1', path([1, 2])), 'PLAYER_READY'],
    ['a second route', onTheWay, order('a1', path([1, 2])), 'ILLEGAL_ACTION'],
    [
      'no movement left',
      exhausted,
      order('a1', path([1, 2])),
      'INSUFFICIENT_MOVEMENT',
    ],
    ['an empty route', start, order('a1', []), 'INVALID_PATH'],
    ['a jump', start, order('a1', path([3, 3])), 'INVALID_PATH'],
    ['a known obstacle', start, order('a1', path([2, 1])), 'INVALID_PATH'],
    ['ready twice', finished, { type: 'turn.ready' }, 'PLAYER_READY'],
  ]

  it.each(cases)('changes nothing: %s', (_name, state, command, code) => {
    const before = structuredClone(state)
    expect(executeCommand(state, 'a', command, rules)).toMatchObject({
      ok: false,
      violation: { code },
    })
    expect(state).toEqual(before)
  })

  it('does not tell an enemy hero from an unknown one', () => {
    const answers = ['x', 'b1'].map((heroId) =>
      executeCommand(start, 'a', order(heroId, path([6, 5])), rules),
    )
    expect(answers[0]).toEqual(answers[1])
  })
})

it('accepts a route whether or not a hidden tile is blocked', () => {
  const route = path([2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1])
  const answers = ['.', '#', 'C', 'R'].map((hidden) => {
    const map = [...openMap]
    map[1] = `......${hidden}.`
    const state = drawMatch({ map, heroes: { a1: [1, 1] } })
    return move(state, 'a1', route).heroes.a1
  })
  expect(new Set(answers.map((hero) => JSON.stringify(hero))).size).toBe(1)
})

describe('the turn change', () => {
  const start = drawMatch({
    map: openMap,
    heroes: { a1: [1, 1], b1: [6, 6] },
  })

  it('renews movement and readiness once both players are ready', () => {
    const moved = advance(move(start, 'a1', path([2, 1])))
    const half = ready(moved, 'a')
    expect(half.turns).toMatchObject({ turn: 1, ready: { a: true, b: false } })
    expect(whereabouts(half, 'a1')).toEqual(standing(2, 1, 7))
    const next = ready(half, 'b')
    expect(next.turns).toEqual({
      turn: 2,
      week: 1,
      ready: { a: false, b: false },
    })
    expect(whereabouts(next, 'a1')).toEqual(standing(2, 1, 8))
  })

  it('waits until the last route has ended', () => {
    const ordered = move(start, 'a1', path([2, 1], [3, 1]))
    const waiting = advance(ready(ready(ordered, 'a'), 'b'))
    expect(waiting.turns.turn).toBe(1)
    const next = advance(waiting)
    expect(next.turns.turn).toBe(2)
    expect(whereabouts(next, 'a1')).toEqual(standing(3, 1, 8))
  })

  it('ends the match after the last turn', () => {
    let state = start
    for (let turn = 1; turn <= rules.balance.turnLimit; turn += 1) {
      expect(state.turns.turn).toBe(turn)
      state = ready(ready(state, 'a'), 'b')
    }
    expect(state.phase).toBe('ended')
    expect(state.result?.reason).toBe('turn_limit')
  })
})
