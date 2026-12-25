import { describe, expect, it } from 'vitest'
import { act } from './actions.js'
import {
  battleOf,
  profiles,
  ruleSet,
  scripted,
  stack,
} from '../../tests/support/battle-fixture.js'
import type { Battle } from './battle.js'

let rolls: number[] = []

function apply(battle: Battle, command: Parameters<typeof act>[4]): Battle {
  const result = act(
    battle,
    profiles,
    ruleSet(),
    'attacker',
    command,
    scripted(...rolls),
  )
  if (!result.ok) throw new Error(`rejected: ${result.violation.message}`)
  return result.value
}

describe('battle log', () => {
  it('records a wait with the side and unit type', () => {
    rolls = []
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const after = apply(battle, { stackId: 'a', action: { kind: 'wait' } })
    expect(after.log).toEqual([
      {
        kind: 'action',
        side: 'attacker',
        unitTypeId: 'militia',
        action: 'wait',
      },
    ])
  })

  it('records a melee strike with the units lost and the counter-strike', () => {
    rolls = []
    const battle = battleOf([
      stack('a', 'attacker', 'knight', 3, { q: 3, r: 3 }),
      stack('d', 'defender', 'militia', 3, { q: 4, r: 3 }),
    ])
    const after = apply(battle, {
      stackId: 'a',
      action: { kind: 'attack', targetStackId: 'd', path: [] },
    })
    expect(after.log).toEqual([
      {
        kind: 'strike',
        side: 'attacker',
        unitTypeId: 'knight',
        targetUnitTypeId: 'militia',
        ranged: false,
        damage: 21,
        losses: 2,
      },
      {
        kind: 'strike',
        side: 'defender',
        unitTypeId: 'militia',
        targetUnitTypeId: 'knight',
        ranged: false,
        damage: 1,
        losses: 0,
      },
    ])
  })

  it('records a miss as a strike with no losses', () => {
    rolls = [1]
    const battle = battleOf([
      stack('a', 'attacker', 'knight', 3, { q: 3, r: 3 }),
      stack('d', 'defender', 'militia', 3, { q: 4, r: 3 }),
    ])
    const after = apply(battle, {
      stackId: 'a',
      action: { kind: 'attack', targetStackId: 'd', path: [] },
    })
    expect(after.log[0]).toMatchObject({
      kind: 'strike',
      damage: 0,
      losses: 0,
    })
  })

  it('records a retreat', () => {
    rolls = []
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const after = apply(battle, { stackId: 'a', action: { kind: 'retreat' } })
    expect(after.log).toEqual([{ kind: 'retreat', side: 'attacker' }])
  })
  it('records the start of a new round once every stack has acted', () => {
    rolls = []
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const waited = apply(battle, { stackId: 'a', action: { kind: 'wait' } })
    const next = act(
      waited,
      profiles,
      ruleSet(),
      'defender',
      { stackId: 'd', action: { kind: 'wait' } },
      scripted(),
    )
    if (!next.ok) throw new Error('defender wait should be accepted')
    expect(next.value.round).toBe(2)
    expect(next.value.log.at(-1)).toEqual({ kind: 'round', round: 2 })
  })
})
