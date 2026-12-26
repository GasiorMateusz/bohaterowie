import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  path,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { changeTurnWhenDone } from './change-turn.js'
import {
  advance,
  move,
  nextTurn,
  ready,
} from '../../tests/support/play-match.js'
import type { GameState } from './index.js'

const start = drawMatch({
  map: ['A.....', '......', '......', '......', '......', '.....B'],
  heroes: { a1: [1, 1], b1: [4, 4] },
})

function goldOf(state: GameState): (number | undefined)[] {
  return ['a', 'b'].map((id) => state.players[id]?.resources.gold)
}

function poolOf(state: GameState) {
  return state.towns['town-a']?.availableRecruits
}

describe('the start of a turn', () => {
  it('pays the income exactly once to each player', () => {
    expect(goldOf(start)).toEqual([20, 20])
    const half = ready(start, 'a')
    expect(goldOf(half)).toEqual([20, 20])
    const second = ready(half, 'b')
    for (const id of ['a', 'b']) {
      expect(second.players[id]?.resources).toEqual({ gold: 25, wood: 12 })
    }
    expect(advance(second, 3)).toBe(second)
    expect(goldOf(ready(second, 'a'))).toEqual([25, 25])
    expect(goldOf(nextTurn(second))).toEqual([30, 30])
  })

  it('pays once when the last route ends after both are ready', () => {
    const walking = nextTurn(move(start, 'a1', path([2, 1], [3, 1])))
    expect(goldOf(walking)).toEqual([20, 20])
    expect(goldOf(advance(walking))).toEqual([20, 20])
    const next = advance(walking, 2)
    expect(next.turns.turn).toBe(2)
    expect(goldOf(next)).toEqual([25, 25])
    expect(advance(next)).toBe(next)
  })

  it('lets the pool grow at turns 6 and 11 up to two weeks', () => {
    const pools = new Map<number, unknown>()
    let state = start
    while (state.phase === 'active') {
      pools.set(state.turns.turn, poolOf(state))
      state = nextTurn(state)
    }
    const oneWeek = { militia: 8, archer: 5, knight: 2 }
    const twoWeeks = { militia: 16, archer: 10, knight: 4 }
    expect(pools.size).toBe(15)
    for (const [turn, pool] of pools) {
      expect(pool, `turn ${turn}`).toEqual(turn < 6 ? oneWeek : twoWeeks)
    }
  })

  it('grows again at turn 11 after units were bought', () => {
    let state = start
    while (state.turns.turn < 10) state = nextTurn(state)
    const emptied = {
      ...state,
      towns: {
        ...state.towns,
        'town-a': {
          ...state.towns['town-a']!,
          availableRecruits: { militia: 0, archer: 7, knight: 1 },
        },
      },
    }
    expect(poolOf(nextTurn(emptied))).toEqual({
      militia: 8,
      archer: 10,
      knight: 3,
    })
  })
})

describe('movement with worn artifacts', () => {
  const wearing = (typeId: string) =>
    withHero({ ...start, items: { x: { id: 'x', typeId } } }, 'a1', {
      equipment: { boots: 'x' },
    })

  it('applies only when movement is renewed', () => {
    const booted = wearing('winged-boots')
    expect(booted.heroes.a1?.movementRemaining).toBe(8)
    expect(nextTurn(booted).heroes.a1?.movementRemaining).toBe(11)
    expect(nextTurn(booted).heroes.b1?.movementRemaining).toBe(8)
  })

  it('never renews below 1', () => {
    const slowed: GameState = wearing('winged-boots')
    const rules = {
      ...testRules,
      balance: { ...testRules.balance, movementPerTurn: -5 },
    }
    const next = changeTurnWhenDone(
      { ...slowed, turns: { ...slowed.turns, ready: { a: true, b: true } } },
      rules,
    )
    expect(next.heroes.a1?.movementRemaining).toBe(1)
  })
})
