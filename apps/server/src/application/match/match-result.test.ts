import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  deepFreeze,
  drawMatch,
  path,
  testRules as rules,
  withMilitia,
} from '../../tests/support/match-fixture.js'
import { playBattles } from '../../tests/support/battle-play.js'
import {
  advance,
  move,
  nextTurn,
  ready,
  tick,
} from '../../tests/support/play-match.js'
import { createArmy } from '../../modules/heroes/index.js'
import { endByDisconnect, projectPlayer, type GameState } from './index.js'

const map = ['A.......', ...Array<string>(6).fill('........'), '.......B']
/** a1 and b1 stand in front of the enemy town and are strong enough. */
// The towns have no garrison, so that a capture ends the match at once.
const start = withEmptyGarrisons(
  withMilitia(
    drawMatch({ map, heroes: { a1: [6, 6], b1: [1, 1], b2: [3, 5] } }),
    { a1: 50, b1: 50 },
  ),
)

function withEmptyGarrisons(state: GameState): GameState {
  const towns = Object.fromEntries(
    Object.entries(state.towns).map(([id, town]) => [
      id,
      { ...town, garrison: createArmy({}) },
    ]),
  )
  return deepFreeze({ ...state, towns })
}

function inLastTurn(state: GameState): GameState {
  const turns = { ...state.turns, turn: rules.balance.turnLimit, week: 3 }
  return deepFreeze({ ...state, turns })
}

function withGold(state: GameState, playerId: string, gold: number): GameState {
  const player = state.players[playerId]!
  const resources = { ...player.resources, gold }
  return deepFreeze({
    ...state,
    players: { ...state.players, [playerId]: { ...player, resources } },
  })
}

describe('the turn limit', () => {
  // Units: 13 in each starting hero, 7 in the garrison; 20 Gold, 10 Wood.
  const even = inLastTurn(
    drawMatch({ map, heroes: { a1: [6, 0], b1: [0, 6] } }),
  )

  it('is a draw when the scores are equal', () => {
    const ended = nextTurn(even)
    expect(ended.phase).toBe('ended')
    expect(ended.result).toEqual({
      winnerId: null,
      reason: 'turn_limit',
      scoreByPlayer: { a: 50, b: 50 },
    })
    // The last turn brings no further income.
    expect(ended.players.a?.resources).toEqual({ gold: 20, wood: 10 })
  })

  it.each([
    ['a', 21, 20],
    ['b', 20, 21],
  ])('is won by %s with the higher score', (winnerId, goldOfA, goldOfB) => {
    const uneven = withGold(withGold(even, 'a', goldOfA), 'b', goldOfB)
    expect(nextTurn(uneven).result).toEqual({
      winnerId,
      reason: 'turn_limit',
      scoreByPlayer: { a: goldOfA + 30, b: goldOfB + 30 },
    })
  })

  it('counts the armies of all active heroes', () => {
    const field = inLastTurn(
      withMilitia(
        drawMatch({ map, heroes: { a1: [6, 0], a2: [4, 0], b1: [0, 6] } }),
        { a1: 1, a2: 10, b1: 6 },
      ),
    )
    // 37 for resources and garrison; without the second hero, b would win.
    expect(nextTurn(field).result).toEqual({
      winnerId: 'a',
      reason: 'turn_limit',
      scoreByPlayer: { a: 48, b: 43 },
    })
  })

  it('counts the losses of a fight in the last step', () => {
    const field = inLastTurn(
      withMilitia(drawMatch({ map, heroes: { a1: [4, 4], b1: [5, 4] } }), {
        a1: 5,
        b1: 3,
      }),
    )
    const waiting = nextTurn(move(field, 'a1', path([5, 4])))
    expect(waiting.phase).toBe('active')
    // The fight is a battle; the turn ends only when it has been played out.
    const { state, messages } = playBattles(tick(waiting).state)
    expect(messages).toHaveLength(2)
    expect(state.result).toEqual({
      winnerId: 'a',
      reason: 'turn_limit',
      // Battle losses differ from the old formula: a keeps one more unit. The
      // battlefield layout (a rectangle, not a rhombus) also shifts the random
      // rolls, so the score moved by one.
      scoreByPlayer: { a: 41, b: 37 },
    })
  })
})

describe('the first end condition', () => {
  const toEnemyTown: Record<'a1' | 'b1', Coord[]> = {
    a1: path([7, 7]),
    b1: path([0, 0]),
  }

  it.each([
    ['a1', 'b1', 'a'],
    ['b1', 'a1', 'b'],
  ] as const)('is the capture by %s, before %s', (first, second, winnerId) => {
    const { state, messages } = tick(
      move(move(start, first, toEnemyTown[first]), second, toEnemyTown[second]),
    )
    expect(state.result).toEqual({ winnerId, reason: 'town' })
    expect(state.heroes[second]).toMatchObject({
      position: start.heroes[second]?.position,
      movementRemaining: 8,
    })
    // No garrison, so the capture is no fight and no report.
    expect(messages).toEqual([])
  })

  it('stops the heroes that would move later in the same step', () => {
    const later = tick(
      move(move(start, 'a1', path([7, 7])), 'b2', path([3, 4])),
    ).state
    expect(later.heroes.b2?.position).toEqual({ x: 3, y: 5 })
    const earlier = tick(
      move(move(start, 'b2', path([3, 4])), 'a1', path([7, 7])),
    ).state
    expect(earlier.heroes.b2?.position).toEqual({ x: 3, y: 4 })
    expect(earlier.result?.reason).toBe('town')
  })

  it('is a capture that happens in the step that ends the last turn', () => {
    const waiting = nextTurn(move(inLastTurn(start), 'a1', path([7, 7])))
    const captured = tick(waiting).state
    expect(captured.result).toEqual({ winnerId: 'a', reason: 'town' })
    expect(captured.turns.turn).toBe(rules.balance.turnLimit)
  })

  it('starts no further turn, even when both players are ready', () => {
    const waiting = nextTurn(move(start, 'a1', path([7, 7])))
    const captured = tick(waiting).state
    expect(captured.result?.reason).toBe('town')
    expect(captured.turns).toBe(waiting.turns)
    expect(captured.players.b?.resources).toEqual({ gold: 20, wood: 10 })
  })

  it('is final', () => {
    const captured = advance(move(start, 'a1', path([7, 7])))
    expect(endByDisconnect(captured)).toBe(captured)
    expect(tick(captured).state).toBe(captured)
    const limited = nextTurn(inLastTurn(start))
    expect(endByDisconnect(limited)).toBe(limited)
    const disconnected = endByDisconnect(move(start, 'a1', path([7, 7])))
    expect(disconnected.result).toEqual({
      winnerId: null,
      reason: 'disconnect',
    })
    expect(tick(disconnected).state).toBe(disconnected)
  })
})

it('shows the same result to both players', () => {
  const endings = [
    advance(move(start, 'a1', path([7, 7]))),
    ready(ready(inLastTurn(start), 'b'), 'a'),
    endByDisconnect(start),
  ]
  for (const ended of endings) {
    const [first, second] = ['a', 'b'].map((id) =>
      JSON.stringify(projectPlayer(ended, id, rules).result),
    )
    expect(first).toBeDefined()
    expect(second).toBe(first)
  }
})
