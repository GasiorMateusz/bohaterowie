import { describe, expect, it } from 'vitest'
import { act } from './actions.js'
import { advanceBattle } from './advance-battle.js'
import {
  battleOf,
  profiles,
  ruleSet,
  scripted,
  stack,
} from '../../tests/support/battle-fixture.js'
import type { Battle } from './battle.js'

function accepted(result: ReturnType<typeof act>): Battle {
  if (!result.ok) throw new Error(`rejected: ${result.violation.message}`)
  return result.value
}

describe('battle flow', () => {
  it('resolves crossing routes in command order: the blocked stack stops', () => {
    const start = battleOf([
      stack('a', 'attacker', 'militia', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 1, { q: 2, r: 3 }),
    ])
    let battle = accepted(
      act(
        start,
        profiles,
        ruleSet(),
        'attacker',
        { stackId: 'a', action: { kind: 'move', path: [{ q: 1, r: 3 }] } },
        scripted(),
      ),
    )
    battle = accepted(
      act(
        battle,
        profiles,
        ruleSet(),
        'defender',
        { stackId: 'd', action: { kind: 'move', path: [{ q: 1, r: 3 }] } },
        scripted(),
      ),
    )
    const moved = advanceBattle(battle, profiles, ruleSet(), scripted())
    expect(moved.stacks.find((s) => s.id === 'a')?.position).toEqual({
      q: 1,
      r: 3,
    })
    expect(moved.stacks.find((s) => s.id === 'd')).toMatchObject({
      position: { q: 2, r: 3 },
      route: null,
    })
    expect(moved.routeOrder).toEqual([])
  })

  it('follows a moved melee target with the speed left and attacks it there', () => {
    const start = battleOf([
      stack('a', 'attacker', 'militia', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 1, { q: 2, r: 3 }),
    ])
    let battle = accepted(
      act(
        start,
        profiles,
        ruleSet(),
        'defender',
        { stackId: 'd', action: { kind: 'move', path: [{ q: 3, r: 3 }] } },
        scripted(),
      ),
    )
    battle = accepted(
      act(
        battle,
        profiles,
        ruleSet(),
        'attacker',
        {
          stackId: 'a',
          action: {
            kind: 'attack',
            targetStackId: 'd',
            path: [{ q: 1, r: 3 }],
          },
        },
        scripted(),
      ),
    )
    // Tick 1: the defender leaves; the attacker reaches (1,0), finds the target gone, and follows.
    battle = advanceBattle(battle, profiles, ruleSet(), scripted())
    expect(battle.stacks.find((s) => s.id === 'd')?.health).toBe(10)
    // Tick 2: the attacker arrives next to the target and strikes.
    battle = advanceBattle(battle, profiles, ruleSet(), scripted())
    expect(battle.stacks.find((s) => s.id === 'd')?.health).toBe(9)
    expect(battle.stacks.find((s) => s.id === 'a')?.route).toBeNull()
  })

  it('ends a melee attack without a hit when the target cannot be reached', () => {
    const start = battleOf([
      stack('a', 'attacker', 'militia', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 1, { q: 2, r: 3 }),
    ])
    let battle = accepted(
      act(
        start,
        profiles,
        ruleSet(),
        'attacker',
        {
          stackId: 'a',
          action: {
            kind: 'attack',
            targetStackId: 'd',
            path: [{ q: 1, r: 3 }],
          },
        },
        scripted(),
      ),
    )
    // Defender out of reach next step: walls it in with a stack-free path is not possible, so move the target far away.
    battle = {
      ...battle,
      stacks: battle.stacks.map((s) =>
        s.id === 'd' ? { ...s, position: { q: 7, r: 7 } } : s,
      ),
    }
    battle = advanceBattle(battle, profiles, ruleSet(), scripted())
    expect(battle.stacks.find((s) => s.id === 'd')?.health).toBe(10)
    expect(battle.stacks.find((s) => s.id === 'a')?.route).toBeNull()
  })

  it('ends the battle when one side is wiped out', () => {
    const start = battleOf([
      stack('a', 'attacker', 'militia', 10, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 1, { q: 1, r: 3 }),
    ])
    const battle = accepted(
      act(
        start,
        profiles,
        ruleSet(),
        'attacker',
        {
          stackId: 'a',
          action: { kind: 'attack', targetStackId: 'd', path: [] },
        },
        scripted(),
      ),
    )
    expect(battle).toMatchObject({
      status: 'won',
      result: { winner: 'attacker', reason: 'annihilation' },
    })
  })

  it('is a draw when the round limit closes with both sides alive', () => {
    const start = battleOf(
      [
        stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
        stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
      ],
      undefined,
      { roundLimit: 1 },
    )
    let battle = accepted(
      act(
        start,
        profiles,
        ruleSet({ roundLimit: 1 }),
        'attacker',
        { stackId: 'a', action: { kind: 'wait' } },
        scripted(),
      ),
    )
    battle = accepted(
      act(
        battle,
        profiles,
        ruleSet({ roundLimit: 1 }),
        'defender',
        { stackId: 'd', action: { kind: 'wait' } },
        scripted(),
      ),
    )
    expect(battle).toMatchObject({
      status: 'draw',
      result: { winner: null, reason: 'roundLimit' },
    })
  })
})
