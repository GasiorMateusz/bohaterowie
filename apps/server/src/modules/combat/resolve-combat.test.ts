import type { Army, UnitStack } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { armyStrength, resolveCombat, type CombatRules } from './index.js'

const rules: CombatRules = {
  unitStrength: { militia: 1, archer: 2, knight: 5 },
  winnerLossPercent: 80,
  drawLossPercent: 50,
}

/** Frozen, so every test also proves that the input is not mutated. */
function army(militia: number, archer = 0, knight = 0): Army {
  const stacks = [
    { unitTypeId: 'militia', count: militia },
    { unitTypeId: 'archer', count: archer },
    { unitTypeId: 'knight', count: knight },
  ].filter(({ count }) => count > 0)
  stacks.forEach((stack) => Object.freeze(stack))
  return Object.freeze({ stacks: Object.freeze(stacks) as UnitStack[] })
}

function smallArmies(): Army[] {
  const armies: Army[] = []
  for (let militia = 0; militia <= 5; militia++) {
    for (let archer = 0; archer <= 3; archer++) {
      for (let knight = 0; knight <= 2; knight++) {
        armies.push(army(militia, archer, knight))
      }
    }
  }
  return armies
}

function countOf(stacks: readonly UnitStack[], unitTypeId: string): number {
  return stacks
    .filter((stack) => stack.unitTypeId === unitTypeId)
    .reduce((total, { count }) => total + count, 0)
}

describe('armyStrength', () => {
  it('sums count times unit strength', () => {
    expect(armyStrength(army(3, 2, 4), rules.unitStrength)).toBe(27)
    expect(armyStrength(army(0), rules.unitStrength)).toBe(0)
  })

  it.each(['dragon', 'toString'])('throws for the unknown unit %s', (id) => {
    const unknown: Army = { stacks: [{ unitTypeId: id, count: 1 }] }
    expect(() => armyStrength(unknown, rules.unitStrength)).toThrow(
      `Unknown unit type "${id}"`,
    )
    expect(() => resolveCombat(army(1), unknown, rules)).toThrow(
      `Unknown unit type "${id}"`,
    )
  })
})

describe('resolveCombat', () => {
  it('resolves a worked example with the real balance values', () => {
    // Strength 10 + 10 + 10 = 30 against 5 + 10 + 5 = 20.
    // The winner loses 0.8 * 20 / 30 = 8/15 of each stack:
    // 10 -> 5.33, 5 -> 2.67, 2 -> 1.07, all rounded down.
    expect(resolveCombat(army(10, 5, 2), army(5, 5, 1), rules)).toEqual({
      winner: 'attacker',
      attacker: { army: army(5, 3, 1), losses: army(5, 2, 1).stacks },
      defender: { army: army(0), losses: army(5, 5, 1).stacks },
    })
  })

  it('rounds half a unit up for each stack on a draw', () => {
    // Strength 3 + 2 + 5 = 10 against 10.
    expect(resolveCombat(army(3, 1, 1), army(0, 5), rules)).toEqual({
      winner: 'draw',
      attacker: { army: army(1), losses: army(2, 1, 1).stacks },
      defender: { army: army(0, 2), losses: army(0, 3).stacks },
    })
  })

  it('kills both single units on a draw', () => {
    const side = { army: army(0), losses: army(1).stacks }
    expect(resolveCombat(army(1), army(1), rules)).toEqual({
      winner: 'draw',
      attacker: side,
      defender: side,
    })
  })

  it('draws without losses when both armies are empty', () => {
    const side = { army: army(0), losses: [] }
    expect(resolveCombat(army(0), army(0), rules)).toEqual({
      winner: 'draw',
      attacker: side,
      defender: side,
    })
  })

  it('lets any army beat an empty one without losses', () => {
    expect(resolveCombat(army(0), army(1, 2), rules)).toEqual({
      winner: 'defender',
      attacker: { army: army(0), losses: [] },
      defender: { army: army(1, 2), losses: [] },
    })
  })

  it('keeps a single-unit winner alive', () => {
    const { winner, attacker } = resolveCombat(army(0, 0, 1), army(4), rules)
    expect(winner).toBe('attacker')
    expect(attacker).toEqual({ army: army(0, 0, 1), losses: [] })
  })

  // Each exact loss is a whole number that some order of floating-point
  // operations on 0.8 or 0.55 puts on the wrong side of the rounding.
  it('does not let floating point shift a whole-number loss', () => {
    // 49 * 0.8 * 10 / 49 = 8
    expect(resolveCombat(army(49), army(10), rules).attacker.losses).toEqual(
      army(8).stacks,
    )
    // Strength 30 against 21: 25 * 0.8 * 21 / 30 = 14
    expect(
      resolveCombat(army(25, 0, 1), army(21), rules).attacker.losses,
    ).toEqual(army(14).stacks)
    // Strength 55 + 6 + 5 = 66 against 45: 55 * 0.8 * 45 / 66 = 30
    expect(
      resolveCombat(army(55, 3, 1), army(45), rules).attacker.losses,
    ).toEqual(army(30, 1).stacks)
    // 100 * 0.55 = 55
    expect(
      resolveCombat(army(100), army(100), { ...rules, drawLossPercent: 55 })
        .attacker.losses,
    ).toEqual(army(55).stacks)
  })

  it.each([80, 99])(
    'holds its invariants for all small armies with winnerLossPercent %i',
    (winnerLossPercent) => {
      const testRules = { ...rules, winnerLossPercent }
      const armies = smallArmies()
      for (const attacker of armies) {
        for (const defender of armies) {
          const result = resolveCombat(attacker, defender, testRules)
          const difference =
            armyStrength(attacker, rules.unitStrength) -
            armyStrength(defender, rules.unitStrength)
          const expectedWinner =
            difference === 0 ? 'draw' : difference > 0 ? 'attacker' : 'defender'
          const problems: string[] = []

          if (result.winner !== expectedWinner) problems.push('winner')
          for (const [side, original] of [
            ['attacker', attacker],
            ['defender', defender],
          ] as const) {
            const { army: survivors, losses } = result[side]
            if ([...survivors.stacks, ...losses].some((s) => s.count <= 0)) {
              problems.push(`${side}: empty stack`)
            }
            for (const id of Object.keys(rules.unitStrength)) {
              const total = countOf(survivors.stacks, id) + countOf(losses, id)
              if (total !== countOf(original.stacks, id)) {
                problems.push(`${side}: ${id} not conserved`)
              }
            }
            if (result.winner === side && survivors.stacks.length === 0) {
              problems.push(`${side}: winner without units`)
            }
            if (
              result.winner !== side &&
              result.winner !== 'draw' &&
              survivors.stacks.length > 0
            ) {
              problems.push(`${side}: loser with units`)
            }
          }
          expect(problems, JSON.stringify({ attacker, defender })).toEqual([])
        }
      }
    },
  )

  it('mirrors the result when the sides are swapped', () => {
    const mirroredWinner = {
      attacker: 'defender',
      defender: 'attacker',
      draw: 'draw',
    } as const
    const armies = smallArmies()
    for (const first of armies) {
      for (const second of armies) {
        const result = resolveCombat(first, second, rules)
        expect(resolveCombat(second, first, rules)).toEqual({
          winner: mirroredWinner[result.winner],
          attacker: result.defender,
          defender: result.attacker,
        })
      }
    }
  })
})

describe('resolveCombat with a strength scale', () => {
  // Without a scale 10 militia against 10 is a draw.
  it('makes the scaled side the stronger one', () => {
    const result = resolveCombat(army(10), army(10), rules, {
      attacker: 120,
      defender: 100,
    })
    expect(result.winner).toBe('attacker')
    // floor(10 × 0.8 × 100 / 120) = 6
    expect(result.attacker.losses).toEqual(army(6).stacks)
  })

  it('changes nothing when both sides are scaled alike', () => {
    const equal = { attacker: 100, defender: 100 }
    expect(resolveCombat(army(10, 5), army(5), rules, equal)).toEqual(
      resolveCombat(army(10, 5), army(5), rules),
    )
  })
})

describe('resolveCombat with a percentage per stack', () => {
  const trained = ({ unitTypeId }: UnitStack) =>
    unitTypeId === 'knight' ? 120 : 100

  // 2 knights are strength 10 and count as 12, against 11 militia.
  it('combines it with the scale of the side', () => {
    const sides = [army(0, 0, 2), army(11)] as const
    expect(resolveCombat(...sides, rules).winner).toBe('defender')
    expect(resolveCombat(...sides, rules, undefined, trained).winner).toBe(
      'attacker',
    )
    expect(
      resolveCombat(...sides, rules, { attacker: 100, defender: 110 }, trained)
        .winner,
    ).toBe('defender')
  })
})
