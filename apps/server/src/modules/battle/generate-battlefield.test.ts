import { describe, expect, it } from 'vitest'
import { createRandom } from '../../kernel/index.js'
import { isPassable } from './battlefield.js'
import {
  generateBattlefield,
  type BattlefieldOptions,
} from './generate-battlefield.js'
import { sameHex, type HexCoord } from './hex-geometry.js'
import { reachableHexes } from './movement.js'

const standard: BattlefieldOptions = {
  size: 8,
  attackerCount: 2,
  defenderCount: 2,
  obstaclePercent: 15,
  maxAttempts: 50,
}

function generateValid(options: BattlefieldOptions, seed: number) {
  const result = generateBattlefield(options, createRandom(seed))
  if (!result.ok) throw new Error(result.violation.message)
  return result.value
}

describe('generateBattlefield', () => {
  it('places each side on its own column with distinct hexes', () => {
    const { battlefield, start } = generateValid(
      { ...standard, attackerCount: 3, defenderCount: 2 },
      7,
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
    expect(generateValid(standard, 42)).toEqual(generateValid(standard, 42))
  })

  it('refuses more stacks than a column can hold', () => {
    expect(() =>
      generateBattlefield(
        { ...standard, size: 4, attackerCount: 5, defenderCount: 1 },
        createRandom(1),
      ),
    ).toThrow(/at most 4/)
  })

  it('places the obstacle count and keeps every stack reachable over 1,000 seeds', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const { battlefield, start } = generateValid(standard, seed)
      expect(battlefield.impassable).toHaveLength(10)
      const starts: HexCoord[] = [...start.attacker, ...start.defender]
      for (const hex of starts) {
        expect(isPassable(battlefield, hex)).toBe(true)
      }
      const [first, ...rest] = starts
      if (first === undefined) throw new Error('No start hexes')
      const reached = reachableHexes(battlefield, [], first, 64)
      for (const hex of rest) {
        expect(reached.some((other) => sameHex(other, hex))).toBe(true)
      }
    }
  })

  it('refuses an obstacle count that does not fit on the board', () => {
    const result = generateBattlefield(
      { ...standard, size: 4, obstaclePercent: 99 },
      createRandom(1),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.violation.code).toBe('INTERNAL_ERROR')
    expect(result.violation.message).toMatch(/Cannot place 16 obstacles/)
  })

  it('reports an explicit failure when no seed in the attempts gives a connected field', () => {
    const crowded = { ...standard, obstaclePercent: 60, maxAttempts: 1 }
    const failures = Array.from({ length: 200 }, (_, index) =>
      generateBattlefield(crowded, createRandom(index + 1)),
    ).filter((result) => !result.ok)
    expect(failures.length).toBeGreaterThan(0)
    for (const failure of failures) {
      if (failure.ok) continue
      expect(failure.violation.message).toBe(
        'No connected battlefield found in 1 attempts',
      )
    }
  })
})
