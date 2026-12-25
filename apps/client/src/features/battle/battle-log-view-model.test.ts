import type { BattleLogEntry } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { describeBattleLog } from './battle-log-view-model.js'

const strike = (
  side: 'attacker' | 'defender',
  losses: number,
  damage: number,
): BattleLogEntry => ({
  kind: 'strike',
  side,
  unitTypeId: 'militia',
  targetUnitTypeId: 'archer',
  ranged: false,
  damage,
  losses,
})

describe('describeBattleLog', () => {
  it('reads each event from the viewer side', () => {
    const entries: BattleLogEntry[] = [
      strike('attacker', 2, 14),
      strike('defender', 0, 0),
      {
        kind: 'action',
        side: 'defender',
        unitTypeId: 'archer',
        action: 'defend',
      },
      { kind: 'retreat', side: 'attacker' },
      { kind: 'round', round: 3 },
    ]
    expect(describeBattleLog(entries, 'attacker')).toEqual([
      'Your Militia strikes Archer: 2 lost, 14 damage',
      'Enemy Militia strikes Archer: miss',
      'Enemy Archer defends',
      'Your hero retreats',
      'Round 3 begins',
    ])
    expect(describeBattleLog(entries, 'defender')[0]).toBe(
      'Enemy Militia strikes Archer: 2 lost, 14 damage',
    )
  })

  it('shows damage that wounds without a unit lost', () => {
    expect(describeBattleLog([strike('defender', 0, 3)], 'attacker')).toEqual([
      'Enemy Militia strikes Archer: 0 lost, 3 damage',
    ])
  })

  it('shows only the latest five events, oldest first', () => {
    const entries = [1, 2, 3, 4, 5, 6, 7].map((round) => ({
      kind: 'round' as const,
      round,
    }))
    expect(describeBattleLog(entries, 'attacker')).toEqual([
      'Round 3 begins',
      'Round 4 begins',
      'Round 5 begins',
      'Round 6 begins',
      'Round 7 begins',
    ])
  })

  it('is empty before the first event', () => {
    expect(describeBattleLog([], 'attacker')).toEqual([])
  })
})
