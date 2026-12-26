import type { BattleStackView, BattleView, Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createFixtureView } from '../../dev/fixture-view.js'
import { initialAppState, type AppState } from '../../session/app-state.js'
import { describeBattleBar } from './battle-hud.js'
import {
  describeBattle,
  noBattleSelection,
  tapBattle,
  chooseBattleAction,
  type AttackTypeOf,
  type BattleSelection,
} from './battle-view-model.js'
import { describeBattleResult } from './battle-result-modal.js'

const attackTypeOf: AttackTypeOf = () => 'melee'

function stack(
  id: string,
  side: BattleStackView['side'],
  position: Coord,
): BattleStackView {
  return {
    id,
    side,
    unitTypeId: 'militia',
    level: 0,
    damage: 2,
    defense: 1,
    unitHealth: 10,
    speed: 3,
    initiative: 1,
    count: 4,
    health: 10,
    position,
    hasActed: false,
    isDefending: false,
  }
}

/** A 6 by 6 field: our militia `A` may walk to (2,1) and (3,1); `B` is an enemy. */
function battle(overrides: Partial<BattleView> = {}): BattleView {
  return {
    battleId: 'battle-1',
    round: 3,
    level: 2,
    status: 'active',
    viewerSide: 'attacker',
    log: [],
    heroLevels: {},
    battlefield: { size: 6, impassable: [] },
    stacks: [
      stack('A', 'attacker', { x: 1, y: 1 }),
      stack('B', 'defender', { x: 5, y: 5 }),
    ],
    canAct: ['A'],
    pendingOpponentStackIds: ['B'],
    legal: {
      A: {
        moves: [
          { x: 2, y: 1 },
          { x: 3, y: 1 },
        ],
        targets: [],
      },
    },
    ...overrides,
  }
}

function appWith(view: BattleView): AppState {
  const base = createFixtureView()
  return {
    ...initialAppState,
    status: { kind: 'match' },
    view: { ...base, battle: view },
  }
}

function modelOf(
  selection: BattleSelection,
  view = battle(),
  app = appWith(view),
) {
  const model = describeBattle(app, selection)
  if (model === null) throw new Error('No battle model')
  return model
}

describe('the battle bar', () => {
  it('names the round and the level', () => {
    expect(describeBattleBar(modelOf(noBattleSelection))).toMatchObject({
      roundText: 'Round 3 · Level 2',
    })
  })

  it('asks for a stack before anything is selected', () => {
    const bar = describeBattleBar(modelOf(noBattleSelection))
    expect(bar.hint).toBe('Tap one of your stacks to choose it.')
    expect(bar.canConfirm).toBe(false)
    expect(bar.canCancel).toBe(false)
    expect(bar.canWait).toBe(false)
  })

  it('offers Wait once a stack is selected, but nothing to confirm yet', () => {
    const bar = describeBattleBar(
      modelOf({ ...noBattleSelection, stackId: 'A' }),
    )
    expect(bar.hint).toBe('Tap a hex to move, or an enemy to strike.')
    expect(bar.canWait).toBe(true)
    expect(bar.canDefend).toBe(true)
    expect(bar.canConfirm).toBe(false)
  })

  it('offers neither Wait nor Defend without a selected stack', () => {
    const bar = describeBattleBar(modelOf(noBattleSelection))
    expect(bar.canWait).toBe(false)
    expect(bar.canDefend).toBe(false)
    expect(bar.canRetreat).toBe(false)
  })

  it('offers Retreat once a stack is selected', () => {
    const bar = describeBattleBar(
      modelOf({ ...noBattleSelection, stackId: 'A' }),
    )
    expect(bar.canRetreat).toBe(true)
  })

  it.each([
    [
      'both heroes',
      { attacker: 4, defender: 2 },
      'Your hero: level 4 · Enemy hero: level 2',
    ],
    ['no enemy hero', { attacker: 4 }, 'Your hero: level 4'],
    ['no own hero', { defender: 2 }, 'Enemy hero: level 2'],
  ])('shows the levels of %s', (_case, heroLevels, text) => {
    const model = modelOf(noBattleSelection, battle({ heroLevels }))
    expect(describeBattleBar(model).levelsText).toBe(text)
  })

  it('says that a retreating hero keeps its units and moves back', () => {
    const selection = chooseBattleAction(
      { ...noBattleSelection, stackId: 'A' },
      'retreat',
    )
    expect(describeBattleBar(modelOf(selection)).hint).toBe(
      'Retreat: the battle ends. Your hero keeps its units and moves back.',
    )
  })

  it('names the chosen move and lets the player confirm or cancel it', () => {
    const chosen = tapBattle(
      battle(),
      { ...noBattleSelection, stackId: 'A' },
      { kind: 'hex', coord: { x: 3, y: 1 } },
      attackTypeOf,
    )
    const bar = describeBattleBar(modelOf(chosen))
    expect(bar.hint).toBe('Move 2 hexes. Tap the hex again to confirm.')
    expect(bar.canConfirm).toBe(true)
    expect(bar.canCancel).toBe(true)
  })

  it('blocks Confirm while the command waits for the server', () => {
    const waiting = appWith(battle())
    const app = {
      ...waiting,
      pending: {
        requestId: 'r1',
        command: {
          type: 'battle.act' as const,
          battleId: 'battle-1',
          stackId: 'A',
          action: { kind: 'wait' as const },
        },
        viewVersion: 1,
      },
    }
    const chosen = chooseBattleAction(
      { ...noBattleSelection, stackId: 'A' },
      'wait',
    )
    const bar = describeBattleBar(modelOf(chosen, battle(), app))
    expect(bar.canConfirm).toBe(false)
    expect(bar.blockedText).toBe('Waiting for the server…')
  })

  it('says the battle is over when it has ended', () => {
    const over: BattleView = {
      ...battle(),
      status: 'won',
      canAct: [],
      result: { winner: 'attacker', reason: 'annihilation' },
    }
    const bar = describeBattleBar(modelOf(noBattleSelection, over))
    expect(bar.hint).toBe('The battle is over.')
    expect(bar.canWait).toBe(false)
  })
})

describe('the battle result', () => {
  const ended = {
    type: 'battle.ended' as const,
    battleId: 'battle-1',
    winner: 'attacker' as const,
    reason: 'annihilation' as const,
    ownLosses: [{ unitTypeId: 'militia', count: 1 }],
    enemyLosses: [{ unitTypeId: 'archer', count: 3 }],
  }

  it('names the winner and both sides of the losses', () => {
    expect(describeBattleResult(ended)).toEqual({
      title: 'The attacker won',
      reason: null,
      ownLosses: '1 Militia',
      enemyLosses: '3 Archer',
      ownExperience: null,
      unitExperience: null,
      enemyExperience: null,
    })
  })

  it('reports a draw at the round limit with no losses', () => {
    expect(
      describeBattleResult({
        ...ended,
        winner: null,
        reason: 'roundLimit',
        ownLosses: [],
        enemyLosses: [],
      }),
    ).toEqual({
      title: 'Draw',
      reason: 'The round limit was reached.',
      ownLosses: 'None',
      enemyLosses: 'None',
      ownExperience: null,
      unitExperience: null,
      enemyExperience: null,
    })
  })
})
