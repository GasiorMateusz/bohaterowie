import { describe, expect, it } from 'vitest'
import { createRandom } from '../../kernel/index.js'
import { isPassable } from './battlefield.js'
import { generateBattlefield } from './generate-battlefield.js'

describe('generateBattlefield', () => {
  it('places each side on its own column with distinct hexes', () => {
    const { battlefield, start } = generateBattlefield(
      { size: 8, attackerCount: 3, defenderCount: 2 },
      createRandom(7),
    )
    expect(battlefield.size).toBe(8)
    expect(start.attacker).toHaveLength(3)
    expect(start.defender).toHaveLength(2)
    expect(start.attacker.every((hex) => hex.q === 0)).toBe(true)
    expect(start.defender.every((hex) => hex.q === 7)).toBe(true)
    const rows = start.attacker.map((hex) => hex.r)
    expect(new Set(rows).size).toBe(3)
    for (const hex of [...start.attacker, ...start.defender]) {
      expect(isPassable(battlefield, hex)).toBe(true)
    }
  })

  it('gives the same field for the same seed', () => {
    const options = { size: 8, attackerCount: 2, defenderCount: 2 }
    expect(generateBattlefield(options, createRandom(42))).toEqual(
      generateBattlefield(options, createRandom(42)),
    )
  })

  it('refuses more stacks than a column can hold', () => {
    expect(() =>
      generateBattlefield(
        { size: 4, attackerCount: 5, defenderCount: 1 },
        createRandom(1),
      ),
    ).toThrow(/at most 4/)
  })
})
