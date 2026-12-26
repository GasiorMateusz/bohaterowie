import type { CombatResolvedMessage } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { inMatch } from '../../dev/app-state.js'
import { createFixtureView } from '../../dev/fixture-view.js'
import { describeMatchStatusDialog } from '../match-status/match-status-view-model.js'
import { describeCombat } from './combat-view-model.js'

const lost: CombatResolvedMessage = {
  type: 'combat.resolved',
  combatId: 'one',
  outcome: 'loss',
  winnerId: null,
  ownLosses: [{ unitTypeId: 'militia', count: 3 }],
  continuation: 'stopped',
}
const won: CombatResolvedMessage = {
  ...lost,
  combatId: 'two',
  outcome: 'win',
  winnerId: 'player-1',
  ownLosses: [],
  enemyLosses: [{ unitTypeId: 'archer', count: 2 }],
}

function appWith(...combatResults: CombatResolvedMessage[]) {
  return inMatch(createFixtureView(), { combatResults })
}

describe('describeCombat', () => {
  it('names neutral units as the winner when nobody else won', () => {
    expect(describeCombat(appWith(lost))).toEqual({
      title: 'Battle lost',
      text: 'Neutral units won the battle.',
      ownLosses: ['3 Militia'],
      enemyLosses: null,
      ownExperience: null,
      unitExperience: null,
      enemyExperience: null,
      button: 'Close',
    })
    const byOpponent = { ...lost, winnerId: 'player-2' }
    expect(describeCombat(appWith(byOpponent))?.text).toContain('opponent')
  })

  it('shows enemy losses only when they are known', () => {
    expect(describeCombat(appWith(won))).toMatchObject({
      title: 'Battle won',
      ownLosses: ['None'],
      enemyLosses: ['2 Archer'],
    })
  })

  it('shows the experience each side gained, also when it is zero', () => {
    const gained = { ...won, ownExperience: 180, enemyExperience: 0 }
    expect(describeCombat(appWith(gained))).toMatchObject({
      ownExperience: 'Experience gained: 180',
      enemyExperience: 'Experience gained: 0',
    })
  })

  it('shows what the own units gained', () => {
    const gained = { ...won, ownUnitExperience: 40 }
    expect(describeCombat(appWith(gained))?.unitExperience).toBe(
      'Your units gained: 40',
    )
  })

  it('shows several battles one after another', () => {
    expect(describeCombat(appWith(lost, won))).toMatchObject({
      title: 'Battle lost',
      button: 'Next battle (1 more)',
    })
    expect(describeCombat(appWith())).toBeNull()
  })

  it('comes before the end of the match', () => {
    const status = {
      kind: 'ended',
      result: { winnerId: 'player-2', reason: 'town' },
    } as const
    const before = { ...appWith(lost), status }
    expect(describeCombat(before)).not.toBeNull()
    expect(describeMatchStatusDialog(before)).toBeNull()

    const after = { ...appWith(), status }
    expect(describeCombat(after)).toBeNull()
    expect(describeMatchStatusDialog(after)?.title).toBe('Defeat')
  })
})
