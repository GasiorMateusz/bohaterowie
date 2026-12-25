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
})
