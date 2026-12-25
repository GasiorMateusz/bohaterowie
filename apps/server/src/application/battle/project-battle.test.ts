import { describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import type { GameState, MatchRules } from '../match/consequences.js'
import { drawMatch, testRules } from '../../tests/support/match-fixture.js'
import { startBattle } from './start-battle.js'
import { projectBattle } from './project-battle.js'

const map = ['A.....', '......', '......', '......', '......', '.....B']

const rules: MatchRules = {
  ...testRules,
  balance: {
    ...defaultBalance,
    battle: { ...defaultBalance.battle, roundLimit: 1 },
  },
}

function fightState(): GameState {
  const state: GameState = {
    ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
    rngState: '0000002a',
  }
  const started = startBattle(
    state,
    'a1',
    { kind: 'hero', heroId: 'b1' },
    rules,
  )
  if (!started.ok) throw new Error(started.violation.message)
  return started.value
}

describe('projectBattle', () => {
  it('shows the battle only to the players who fight in it', () => {
    const state = fightState()
    expect(projectBattle(state, 'outsider', rules)).toBeUndefined()
  })

  it('lets each side command only its own stacks and lists the opponent to act', () => {
    const state = fightState()
    const attacker = state.heroes.a1?.ownerId ?? ''
    const defender = state.heroes.b1?.ownerId ?? ''
    const attackerView = projectBattle(state, attacker, rules)
    const defenderView = projectBattle(state, defender, rules)
    if (!attackerView || !defenderView) throw new Error('no battle view')

    expect(attackerView.viewerSide).toBe('attacker')
    expect(defenderView.viewerSide).toBe('defender')
    expect(attackerView.canAct.length).toBeGreaterThan(0)
    for (const id of attackerView.canAct) {
      expect(id).toContain(':attacker:')
      expect(attackerView.legal[id]).toBeDefined()
    }
    for (const id of attackerView.pendingOpponentStackIds) {
      expect(id).toContain(':defender:')
    }
    // Options are only given for the stacks the viewer may command.
    expect(Object.keys(attackerView.legal).sort()).toEqual(
      [...attackerView.canAct].sort(),
    )
  })
})
