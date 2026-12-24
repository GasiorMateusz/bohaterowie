import { describe, expect, it } from 'vitest'
import { changeTurn, markReady, startTurns, type TurnState } from './index.js'

const rules = { turnLimit: 15, turnsPerWeek: 5 }

function ready(state: TurnState, ...playerIds: string[]): TurnState {
  return playerIds.reduce((current, playerId) => {
    const result = markReady(current, playerId)
    if (!result.ok) throw new Error(result.violation.message)
    return result.value
  }, state)
}

function deepFreeze(state: TurnState): TurnState {
  Object.freeze(state.ready)
  return Object.freeze(state)
}

describe('markReady', () => {
  it('marks only the given player', () => {
    const state = ready(startTurns(['a', 'b']), 'a')

    expect(state).toEqual({ turn: 1, week: 1, ready: { a: true, b: false } })
  })

  it('rejects a second readiness in the same turn', () => {
    const state = ready(startTurns(['a', 'b']), 'a')

    expect(markReady(state, 'a')).toMatchObject({
      ok: false,
      violation: { code: 'PLAYER_READY' },
    })
  })

  it('rejects a player who is not in the match', () => {
    expect(markReady(startTurns(['a', 'b']), 'c')).toMatchObject({
      ok: false,
      violation: { code: 'PLAYER_NOT_FOUND' },
    })
  })
})

describe('changeTurn', () => {
  it('waits until both players are ready', () => {
    const state = startTurns(['a', 'b'])

    expect(changeTurn(state, false, rules)).toEqual({ kind: 'waiting' })
    expect(changeTurn(ready(state, 'a'), false, rules)).toEqual({
      kind: 'waiting',
    })
    expect(changeTurn(ready(state, 'b'), false, rules)).toEqual({
      kind: 'waiting',
    })
  })

  it('waits for active routes, also on the last turn', () => {
    const first = ready(startTurns(['a', 'b']), 'a', 'b')

    expect(changeTurn(first, true, rules)).toEqual({ kind: 'waiting' })
    expect(changeTurn({ ...first, turn: 15, week: 3 }, true, rules)).toEqual({
      kind: 'waiting',
    })
  })

  it('advances the turn and resets readiness', () => {
    const state = ready(startTurns(['a', 'b']), 'a', 'b')

    expect(changeTurn(state, false, rules)).toEqual({
      kind: 'next',
      state: { turn: 2, week: 1, ready: { a: false, b: false } },
      weekStarted: false,
    })
  })

  it('starts weeks at turns 6 and 11 and ends after turn 15', () => {
    let state = startTurns(['a', 'b'])
    const weekStarts: { turn: number; week: number }[] = []

    for (;;) {
      const change = changeTurn(ready(state, 'a', 'b'), false, rules)
      if (change.kind !== 'next') {
        expect(change).toEqual({ kind: 'limitReached' })
        break
      }
      state = change.state
      if (change.weekStarted) {
        weekStarts.push({ turn: state.turn, week: state.week })
      }
    }

    expect(state).toMatchObject({ turn: 15, week: 3 })
    expect(weekStarts).toEqual([
      { turn: 6, week: 2 },
      { turn: 11, week: 3 },
    ])
  })
})

it('never mutates the given state', () => {
  const initial = deepFreeze(startTurns(['a', 'b']))
  const oneReady = deepFreeze(ready(initial, 'a'))
  const bothReady = deepFreeze(ready(oneReady, 'b'))
  changeTurn(bothReady, false, rules)

  expect(initial.ready).toEqual({ a: false, b: false })
  expect(oneReady.ready).toEqual({ a: true, b: false })
  expect(bothReady).toEqual({ turn: 1, week: 1, ready: { a: true, b: true } })
})
