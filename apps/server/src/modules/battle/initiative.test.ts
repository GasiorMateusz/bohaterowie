import { describe, expect, it } from 'vitest'
import { actableStacks, advanceSchedule, startSchedule } from './initiative.js'
import {
  createStack,
  type BattleStack,
  type UnitCombatProfile,
} from './stack.js'

const profiles: Record<string, UnitCombatProfile> = {
  militia: {
    initiative: 1,
    unitHealth: 10,
    damageStrength: 2,
    defense: 1,
    speed: 3,
    attackType: 'melee',
  },
  archer: {
    initiative: 2,
    unitHealth: 8,
    damageStrength: 3,
    defense: 1,
    speed: 2,
    attackType: 'ranged',
    range: 4,
  },
  zero: {
    initiative: 0,
    unitHealth: 5,
    damageStrength: 1,
    defense: 0,
    speed: 1,
    attackType: 'melee',
  },
  top: {
    initiative: 5,
    unitHealth: 9,
    damageStrength: 2,
    defense: 1,
    speed: 2,
    attackType: 'melee',
  },
}

function profileOf(unitTypeId: string): UnitCombatProfile {
  const profile = profiles[unitTypeId]
  if (!profile) throw new Error(`no test profile for ${unitTypeId}`)
  return profile
}

function stack(
  id: string,
  side: BattleStack['side'],
  unitTypeId: string,
): BattleStack {
  return createStack({
    id,
    side,
    unitTypeId,
    count: 1,
    position: { q: 0, r: 0 },
    profile: profileOf(unitTypeId),
  })
}

describe('initiative schedule', () => {
  it('opens the highest level with living stacks', () => {
    const stacks = [
      stack('a', 'attacker', 'militia'),
      stack('d', 'defender', 'archer'),
    ]
    const { schedule } = startSchedule(stacks, profiles)
    expect(schedule).toEqual({ round: 1, level: 2 })
  })

  it('moves to the next level when the current one has no actable stacks', () => {
    const stacks = [
      { ...stack('a', 'attacker', 'archer'), hasActed: true },
      stack('d', 'defender', 'militia'),
    ]
    const next = advanceSchedule({ round: 1, level: 2 }, stacks, profiles)
    expect(next.schedule).toEqual({ round: 1, level: 1 })
    expect(actableStacks(next.stacks, profiles, 1).map((s) => s.id)).toEqual([
      'd',
    ])
  })

  it('skips a level whose only stack was killed before it opened', () => {
    // The defender archer died before level 2 opened: only level 1 remains.
    const stacks = [
      { ...stack('a', 'attacker', 'archer'), hasActed: true },
      stack('d', 'defender', 'militia'),
      stack('e', 'attacker', 'militia'),
    ]
    const next = advanceSchedule({ round: 1, level: 2 }, stacks, profiles)
    expect(next.schedule.level).toBe(1)
    expect(actableStacks(next.stacks, profiles, 1).map((s) => s.id)).toEqual([
      'd',
      'e',
    ])
  })

  it('starts a new round at level 5 with every stack reset', () => {
    const stacks = [
      {
        ...stack('a', 'attacker', 'zero'),
        hasActed: true,
        hasStruckBack: true,
      },
      { ...stack('d', 'defender', 'zero'), hasActed: true },
    ]
    const next = advanceSchedule({ round: 1, level: 0 }, stacks, profiles)
    expect(next.schedule).toEqual({ round: 2, level: 0 })
    expect(next.stacks.every((s) => !s.hasActed && !s.hasStruckBack)).toBe(true)
  })

  it('acts initiative 0 stacks last in a round', () => {
    const stacks = [
      stack('a', 'attacker', 'zero'),
      stack('d', 'defender', 'zero'),
    ]
    expect(startSchedule(stacks, profiles).schedule.level).toBe(0)
  })

  it('keeps a level open while one of its stacks still has a route', () => {
    const walking = {
      ...stack('a', 'attacker', 'archer'),
      hasActed: true,
      route: { path: [{ q: 1, r: 0 }], stepsLeft: 1 },
    }
    const stacks = [walking, stack('d', 'defender', 'militia')]
    const next = advanceSchedule({ round: 1, level: 2 }, stacks, profiles)
    expect(next.schedule.level).toBe(2)
  })

  it('clears Defend when the stack level opens again', () => {
    const defending = {
      ...stack('d', 'defender', 'militia'),
      isDefending: true,
    }
    const stacks = [
      { ...stack('a', 'attacker', 'archer'), hasActed: true },
      defending,
    ]
    const next = advanceSchedule({ round: 1, level: 2 }, stacks, profiles)
    expect(next.stacks.find((s) => s.id === 'd')?.isDefending).toBe(false)
  })
})

describe('Defend across rounds', () => {
  it('keeps Defend when the new round opens above the defender level', () => {
    // The round ends at level 0; the new round opens at level 2 (the archer),
    // so the militia at level 1 keeps its Defend until its own level opens.
    const defending = {
      ...stack('d', 'defender', 'militia'),
      isDefending: true,
    }
    const stacks = [
      { ...stack('a', 'attacker', 'zero'), hasActed: true },
      { ...stack('z', 'defender', 'archer') },
      defending,
    ]
    const next = advanceSchedule({ round: 1, level: 0 }, stacks, profiles)
    expect(next.schedule).toEqual({ round: 2, level: 2 })
    expect(next.stacks.find((s) => s.id === 'd')?.isDefending).toBe(true)
  })

  it('clears Defend when the new round opens at level 5', () => {
    const stacks = [
      { ...stack('a', 'attacker', 'top'), hasActed: true },
      { ...stack('d', 'defender', 'top'), hasActed: true, isDefending: true },
    ]
    const next = advanceSchedule({ round: 1, level: 0 }, stacks, profiles)
    expect(next.schedule).toEqual({ round: 2, level: 5 })
    expect(next.stacks.find((s) => s.id === 'd')?.isDefending).toBe(false)
  })
})
