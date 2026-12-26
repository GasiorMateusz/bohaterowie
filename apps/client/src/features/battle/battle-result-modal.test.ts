import type { BattleEndedMessage } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { describeBattleResult } from './battle-result-modal.js'

function ended(overrides: Partial<BattleEndedMessage>): BattleEndedMessage {
  return {
    type: 'battle.ended',
    battleId: 'battle-1',
    winner: 'defender',
    reason: 'retreat',
    ownLosses: [{ unitTypeId: 'militia', count: 10 }],
    enemyLosses: [],
    ...overrides,
  }
}

describe('describeBattleResult', () => {
  it('says that a hero retreated, and who won', () => {
    const result = describeBattleResult(ended({}))
    expect(result.title).toBe('The defender won')
    expect(result.reason).toBe('A hero retreated.')
  })

  it('gives no reason for a battle won in combat', () => {
    const result = describeBattleResult(
      ended({ winner: 'attacker', reason: 'annihilation' }),
    )
    expect(result.reason).toBeNull()
  })

  it('shows the experience of both sides', () => {
    const result = describeBattleResult(
      ended({ ownExperience: 0, enemyExperience: 154 }),
    )
    expect(result.ownExperience).toBe('Experience gained: 0')
    expect(result.enemyExperience).toBe('Experience gained: 154')
  })

  it('shows no experience for a side without a hero', () => {
    const result = describeBattleResult(ended({ enemyExperience: 79 }))
    expect(result.ownExperience).toBeNull()
  })
})

describe('unit experience in the battle result', () => {
  it('shows what the own units gained', () => {
    const result = describeBattleResult(ended({ ownUnitExperience: 40 }))
    expect(result.unitExperience).toBe('Your units gained: 40')
    expect(describeBattleResult(ended({})).unitExperience).toBeNull()
  })
})
