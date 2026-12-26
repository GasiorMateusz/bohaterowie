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

const rejected = (
  battle: Battle,
  command: Parameters<typeof act>[4],
  side: 'attacker' | 'defender' = 'attacker',
) => {
  const result = act(battle, profiles, ruleSet(), side, command, scripted())
  expect(result.ok).toBe(false)
  return result
}

describe('battle actions', () => {
  it('rejects a stack of the other side and changes nothing', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    rejected(battle, { stackId: 'd', action: { kind: 'wait' } })
    expect(battle.stacks.find((s) => s.id === 'd')?.hasActed).toBe(false)
  })

  it('rejects a second activation in the same round', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const waited = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'wait' } },
      scripted(),
    )
    if (!waited.ok) throw new Error('wait should be accepted')
    const again = act(
      waited.value,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'wait' } },
      scripted(),
    )
    expect(again.ok).toBe(false)
  })

  it('rejects a stack that is not on the current level', () => {
    // The archer (initiative 2) opens the battle; the militia (1) must wait.
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    expect(battle.level).toBe(2)
    rejected(battle, { stackId: 'd', action: { kind: 'wait' } }, 'defender')
  })

  it('rejects every action once the battle is over', () => {
    const battle = {
      ...battleOf([stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 })]),
      status: 'won' as const,
    }
    rejected(battle, { stackId: 'a', action: { kind: 'wait' } })
  })

  it('wait ends the activation with no other effect', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'wait' } },
      scripted(),
    )
    if (!result.ok) throw new Error('wait should be accepted')
    expect(result.value.stacks.find((s) => s.id === 'a')).toMatchObject({
      hasActed: true,
      isDefending: false,
      count: 2,
    })
  })

  it('defend marks the stack as defending and acted', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'defend' } },
      scripted(),
    )
    if (!result.ok) throw new Error('defend should be accepted')
    expect(result.value.stacks.find((s) => s.id === 'a')).toMatchObject({
      hasActed: true,
      isDefending: true,
    })
  })

  it('melee attack next to the target resolves at once, with strike back', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 1, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      {
        stackId: 'a',
        action: { kind: 'attack', targetStackId: 'd', path: [] },
      },
      scripted(),
    )
    if (!result.ok) throw new Error('attack should be accepted')
    // 2 × (2 − 1) = 2 damage each way: 20 − 2 and 20 − 2.
    expect(result.value.stacks.find((s) => s.id === 'd')?.health).toBe(18)
    expect(result.value.stacks.find((s) => s.id === 'a')?.health).toBe(18)
    expect(result.value.stacks.find((s) => s.id === 'd')?.hasStruckBack).toBe(
      true,
    )
  })

  it('rejects a melee attack that does not end next to the target', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 5, r: 3 }),
    ])
    rejected(battle, {
      stackId: 'a',
      action: { kind: 'attack', targetStackId: 'd', path: [{ q: 1, r: 3 }] },
    })
  })

  it('rejects an attack by a ranged stack and a shot by a melee stack', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
      stack('m', 'attacker', 'militia', 1, { q: 0, r: 1 }),
      stack('d', 'defender', 'militia', 2, { q: 2, r: 3 }),
    ])
    const archerBattle = { ...battle, level: 2 }
    rejected(archerBattle, {
      stackId: 'a',
      action: { kind: 'attack', targetStackId: 'd', path: [{ q: 1, r: 3 }] },
    })
    const militiaBattle = { ...battle, level: 1 }
    rejected(militiaBattle, {
      stackId: 'm',
      action: { kind: 'shoot', targetStackId: 'd' },
    })
  })

  it('shoots within range without moving and without strike back', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 3, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 4, { q: 3, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'shoot', targetStackId: 'd' } },
      scripted(),
    )
    if (!result.ok) throw new Error('shot should be accepted')
    // 3 × (3 − 1) = 6 damage: 40 − 6 = 34; the archer keeps its place and health.
    expect(result.value.stacks.find((s) => s.id === 'd')?.health).toBe(34)
    expect(result.value.stacks.find((s) => s.id === 'd')?.hasStruckBack).toBe(
      false,
    )
    expect(result.value.stacks.find((s) => s.id === 'a')).toMatchObject({
      position: { q: 0, r: 3 },
      health: 24,
    })
  })

  it('rejects a shot out of range', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 1, { q: 7, r: 3 }),
    ])
    rejected(battle, {
      stackId: 'a',
      action: { kind: 'shoot', targetStackId: 'd' },
    })
  })

  it('plans a move and rejects a blocked or too long one', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const tooLong = [
      { q: 1, r: 3 },
      { q: 2, r: 3 },
      { q: 3, r: 3 },
      { q: 4, r: 3 },
    ]
    rejected(battle, { stackId: 'a', action: { kind: 'move', path: tooLong } })
    const planned = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'move', path: [{ q: 1, r: 3 }] } },
      scripted(),
    )
    if (!planned.ok) throw new Error('move should be accepted')
    expect(planned.value.routeOrder).toEqual(['a'])
    expect(planned.value.stacks.find((s) => s.id === 'a')?.route).toMatchObject(
      { path: [{ q: 1, r: 3 }], stepsLeft: 3 },
    )
  })
})

describe('shooting', () => {
  const shot = (battle: Battle, stackId: string, targetStackId: string) =>
    act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId, action: { kind: 'shoot', targetStackId } },
      scripted(),
    )

  it('shoots an adjacent enemy from its own hex', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 4, { q: 1, r: 3 }),
    ])
    const result = shot(battle, 'a', 'd')
    if (!result.ok) throw new Error('an adjacent shot should be accepted')
    // One archer deals 1 × (3 − 1) = 2 damage to 40 health.
    expect(result.value.stacks.find((s) => s.id === 'd')?.health).toBe(38)
  })

  it('shoots across impassable hexes, which do not block shooting', () => {
    const battle = battleOf(
      [
        stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
        stack('d', 'defender', 'militia', 4, { q: 3, r: 3 }),
      ],
      {
        size: 8,
        impassable: [
          { q: 1, r: 3 },
          { q: 2, r: 3 },
        ],
      },
    )
    const result = shot(battle, 'a', 'd')
    if (!result.ok) throw new Error('a shot over obstacles should be accepted')
    // One archer deals 1 × (3 − 1) = 2 damage to 40 health.
    expect(result.value.stacks.find((s) => s.id === 'd')?.health).toBe(38)
  })

  it('ends the activation, so the shooter cannot act again in the round', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'archer', 1, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 4, { q: 3, r: 3 }),
    ])
    const first = shot(battle, 'a', 'd')
    if (!first.ok) throw new Error('the first shot should be accepted')
    rejected(first.value, {
      stackId: 'a',
      action: { kind: 'shoot', targetStackId: 'd' },
    })
  })
})

describe('wait and defend', () => {
  it('changes nothing about its stack but the acted flag', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const before = battle.stacks.find((s) => s.id === 'a')
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'wait' } },
      scripted(),
    )
    if (!result.ok) throw new Error('wait should be accepted')
    expect(result.value.stacks.find((s) => s.id === 'a')).toEqual({
      ...before,
      hasActed: true,
    })
    expect(result.value.routeOrder).toEqual(battle.routeOrder)
  })
})

describe('retreat', () => {
  it('ends the battle at once for the other side', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'attacker',
      { stackId: 'a', action: { kind: 'retreat' } },
      scripted(),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject({
      status: 'won',
      result: { winner: 'defender', reason: 'retreat' },
    })
  })

  it('lets the defending side retreat, so the attacker wins', () => {
    const battle = battleOf([
      stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
      stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
    ])
    const result = act(
      battle,
      profiles,
      ruleSet(),
      'defender',
      { stackId: 'd', action: { kind: 'retreat' } },
      scripted(),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.result).toEqual({
      winner: 'attacker',
      reason: 'retreat',
    })
  })

  it('refuses a retreat by a hero that stands in a town', () => {
    const battle: Battle = {
      ...battleOf([
        stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
        stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
      ]),
      retreatBlocked: ['attacker'],
    }
    const refused = rejected(battle, {
      stackId: 'a',
      action: { kind: 'retreat' },
    })
    expect(refused.ok ? '' : refused.violation.message).toBe(
      'A hero in a town cannot retreat',
    )
  })

  it('refuses a retreat by a town garrison, which has no hero to take away', () => {
    const battle: Battle = {
      ...battleOf([
        stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
        stack('d', 'defender', 'militia', 2, { q: 7, r: 3 }),
      ]),
      defender: { kind: 'town', playerId: 'b', townId: 'town-b' },
    }
    const refused = rejected(
      battle,
      { stackId: 'd', action: { kind: 'retreat' } },
      'defender',
    )
    expect(refused.ok ? '' : refused.violation.message).toBe(
      'A town garrison cannot retreat',
    )
  })
})

describe('a speed bonus', () => {
  it('lengthens the move that a stack may make', () => {
    const path = [1, 2, 3, 4].map((q) => ({ q, r: 3 }))
    const move = (speedBonus: number) =>
      act(
        battleOf([
          {
            ...stack('a', 'attacker', 'militia', 2, { q: 0, r: 3 }),
            speedBonus,
          },
          stack('d', 'defender', 'militia', 2, { q: 7, r: 7 }),
        ]),
        profiles,
        ruleSet(),
        'attacker',
        { stackId: 'a', action: { kind: 'move', path } },
        scripted(),
      )
    expect(move(0).ok).toBe(false)
    const boosted = move(1)
    expect(boosted.ok && boosted.value.stacks[0]?.route?.stepsLeft).toBe(4)
  })
})
