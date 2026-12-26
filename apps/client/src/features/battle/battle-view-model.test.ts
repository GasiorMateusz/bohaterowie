import type { BattleStackView, BattleView, Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createFixtureView } from '../../dev/fixture-view.js'
import { initialAppState, type AppState } from '../../session/app-state.js'
import {
  battleTapAt,
  chooseBattleAction,
  describeBattle,
  noBattleSelection,
  tapBattle,
  type AttackTypeOf,
  type BattleSelection,
} from './battle-view-model.js'

const attackTypes: Record<string, 'melee' | 'ranged'> = {
  militia: 'melee',
  archer: 'ranged',
}
const attackTypeOf: AttackTypeOf = (unitTypeId) => attackTypes[unitTypeId]

function stack(
  id: string,
  side: BattleStackView['side'],
  unitTypeId: string,
  position: Coord,
): BattleStackView {
  return {
    id,
    side,
    unitTypeId,
    count: 5,
    health: 10,
    position,
    level: 0,
    damage: 2,
    defense: 1,
    unitHealth: 10,
    speed: 3,
    initiative: 1,
    hasActed: false,
    isDefending: false,
  }
}

/**
 * A 6 by 6 field with no obstacles. The attacker's militia `A` stands at (1,1)
 * and may walk to the listed hexes; the defender's militia `B` stands at (3,1).
 */
function battle(overrides: Partial<BattleView> = {}): BattleView {
  return {
    battleId: 'battle-1',
    round: 2,
    level: 4,
    status: 'active',
    viewerSide: 'attacker',
    log: [],
    heroLevels: {},
    battlefield: { size: 6, impassable: [] },
    stacks: [
      stack('A', 'attacker', 'militia', { x: 1, y: 1 }),
      stack('R', 'attacker', 'archer', { x: 0, y: 3 }),
      stack('B', 'defender', 'militia', { x: 3, y: 1 }),
      stack('E', 'defender', 'archer', { x: 5, y: 3 }),
    ],
    canAct: ['A', 'R'],
    pendingOpponentStackIds: ['B', 'E'],
    legal: {
      A: {
        moves: [
          { x: 2, y: 0 },
          { x: 2, y: 1 },
          { x: 2, y: 2 },
          { x: 1, y: 0 },
          { x: 1, y: 2 },
        ],
        targets: ['B'],
      },
      R: {
        moves: [
          { x: 0, y: 2 },
          { x: 1, y: 3 },
        ],
        targets: ['B', 'E'],
      },
    },
    ...overrides,
  }
}

const start: BattleSelection = noBattleSelection

/** The app state that shows the battle, for the view model's description. */
function battleApp(view: BattleView): AppState {
  return {
    ...initialAppState,
    status: { kind: 'match' },
    view: { ...createFixtureView(), battle: view },
  }
}

describe('selecting a stack', () => {
  it('selects an own stack that may act and forgets the draft', () => {
    const withDraft = { ...start, draft: { kind: 'wait' as const } }
    const selected = tapBattle(
      battle(),
      withDraft,
      { kind: 'stack', stackId: 'R' },
      attackTypeOf,
    )
    expect(selected).toEqual({
      stackId: 'R',
      draft: null,
      attackChoice: null,
      inspectedStackId: 'R',
    })
  })

  it('ignores an own stack that has already acted', () => {
    const acted = battle({ canAct: ['R'] })
    const selected = tapBattle(
      acted,
      start,
      { kind: 'stack', stackId: 'A' },
      attackTypeOf,
    )
    expect(selected).toEqual({ ...start, inspectedStackId: 'A' })
  })
})

describe('inspecting a stack', () => {
  it('opens the details of an enemy stack without selecting anything', () => {
    const inspected = tapBattle(
      battle(),
      start,
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    expect(inspected).toEqual({ ...start, inspectedStackId: 'B' })
  })

  it('keeps the inspected stack when a hex is tapped', () => {
    const inspected = { ...start, inspectedStackId: 'B' }
    const moved = tapBattle(
      battle(),
      { ...inspected, stackId: 'A' },
      { kind: 'hex', coord: { x: 2, y: 1 } },
      attackTypeOf,
    )
    expect(moved.inspectedStackId).toBe('B')
  })

  it('keeps the inspected stack when an enemy is tapped to strike it', () => {
    const attack = battle({
      legal: {
        A: { moves: [{ x: 2, y: 1 }], targets: ['B'] },
      },
    })
    const struck = tapBattle(
      attack,
      { ...start, stackId: 'A' },
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    expect(struck.draft).toMatchObject({ kind: 'attack', targetStackId: 'B' })
    expect(struck.inspectedStackId).toBe('B')
  })

  it('describes the inspected stack, own or enemy, in the model', () => {
    const model = describeBattle(battleApp(battle()), {
      ...start,
      inspectedStackId: 'B',
    })
    expect(model?.inspected).toMatchObject({ id: 'B', side: 'defender' })
    expect(model?.viewerSide).toBe('attacker')
  })

  it('keeps the inspected stack when the selection is dropped', () => {
    const selection = {
      stackId: 'A',
      draft: null,
      attackChoice: null,
      inspectedStackId: 'B',
    }
    const model = describeBattle(
      battleApp(battle({ canAct: ['R'] })),
      selection,
    )
    expect(model?.selected).toBeNull()
    expect(model?.inspected?.id).toBe('B')
  })

  it('shows nothing when the inspected stack is gone', () => {
    const model = describeBattle(
      battleApp(
        battle({ stacks: [stack('A', 'attacker', 'militia', { x: 1, y: 1 })] }),
      ),
      { ...start, inspectedStackId: 'B' },
    )
    expect(model?.inspected).toBeNull()
  })
})

describe('moving', () => {
  const selected = { ...start, stackId: 'A' }

  it('builds a move along the walk inside the reachable hexes', () => {
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'hex', coord: { x: 2, y: 0 } },
      attackTypeOf,
    )
    expect(tapped.draft).toEqual({ kind: 'move', path: [{ x: 2, y: 0 }] })
  })

  it('walks around the stack when the target hex is two steps away', () => {
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'hex', coord: { x: 2, y: 2 } },
      attackTypeOf,
    )
    expect(tapped.draft).toEqual({
      kind: 'move',
      path: [
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
    })
  })

  it('does nothing for a hex that the server did not list', () => {
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'hex', coord: { x: 5, y: 5 } },
      attackTypeOf,
    )
    expect(tapped).toBe(selected)
  })

  it('does nothing without a selected stack', () => {
    const tapped = tapBattle(
      battle(),
      start,
      { kind: 'hex', coord: { x: 2, y: 0 } },
      attackTypeOf,
    )
    expect(tapped).toBe(start)
  })
})

describe('attacking a melee target', () => {
  const selected = { ...start, stackId: 'A' }

  it('asks the player to pick the hex when several hexes next to the target work', () => {
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    expect(tapped.draft).toBeNull()
    expect(tapped.attackChoice).toEqual({
      targetStackId: 'B',
      hexes: [
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
    })
  })

  it('builds the attack once the player picks one of the hexes', () => {
    const choosing = tapBattle(
      battle(),
      selected,
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    const attacking = tapBattle(
      battle(),
      choosing,
      { kind: 'hex', coord: { x: 2, y: 1 } },
      attackTypeOf,
    )
    expect(attacking.draft).toEqual({
      kind: 'attack',
      targetStackId: 'B',
      path: [{ x: 2, y: 1 }],
    })
    expect(attacking.attackChoice).toBeNull()
  })

  it('sends an empty path when the stack already stands next to the target', () => {
    const adjacent = battle({
      stacks: [
        stack('A', 'attacker', 'militia', { x: 2, y: 1 }),
        stack('B', 'defender', 'militia', { x: 3, y: 1 }),
      ],
      canAct: ['A'],
      legal: { A: { moves: [], targets: ['B'] } },
    })
    const tapped = tapBattle(
      adjacent,
      selected,
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    expect(tapped.draft).toEqual({
      kind: 'attack',
      targetStackId: 'B',
      path: [],
    })
  })

  it('ignores a target that the server did not list', () => {
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'stack', stackId: 'E' },
      attackTypeOf,
    )
    expect(tapped).toEqual({ ...selected, inspectedStackId: 'E' })
  })
})

describe('shooting', () => {
  it('builds a shot at a listed target without a walk', () => {
    const selected = { ...start, stackId: 'R' }
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'stack', stackId: 'E' },
      attackTypeOf,
    )
    expect(tapped.draft).toEqual({ kind: 'shoot', targetStackId: 'E' })
  })

  it('keeps a hex tap of a ranged stack as a move, not a shot', () => {
    const selected = { ...start, stackId: 'R' }
    const tapped = tapBattle(
      battle(),
      selected,
      { kind: 'hex', coord: { x: 1, y: 3 } },
      attackTypeOf,
    )
    expect(tapped.draft).toEqual({ kind: 'move', path: [{ x: 1, y: 3 }] })
  })

  it('leaves the shot waiting for Confirm', () => {
    const shooting = tapBattle(
      battle(),
      { ...start, stackId: 'R' },
      { kind: 'stack', stackId: 'E' },
      attackTypeOf,
    )
    const model = describeBattle(
      {
        ...initialAppState,
        status: { kind: 'match' },
        view: { ...createFixtureView(), battle: battle() },
      },
      shooting,
    )
    expect(model?.command).toEqual({
      type: 'battle.act',
      battleId: 'battle-1',
      stackId: 'R',
      action: { kind: 'shoot', targetStackId: 'E' },
    })
  })
})

describe('waiting and defending', () => {
  it('chooses wait for the selected stack, to be confirmed', () => {
    const chosen = chooseBattleAction({ ...start, stackId: 'A' }, 'wait')
    expect(chosen.draft).toEqual({ kind: 'wait' })
  })

  it('chooses defend for the selected stack', () => {
    const chosen = chooseBattleAction({ ...start, stackId: 'A' }, 'defend')
    expect(chosen.draft).toEqual({ kind: 'defend' })
  })

  it('chooses retreat for the selected stack', () => {
    const chosen = chooseBattleAction({ ...start, stackId: 'A' }, 'retreat')
    expect(chosen.draft).toEqual({ kind: 'retreat' })
  })

  it('builds the defend command for Confirm', () => {
    const chosen = chooseBattleAction({ ...start, stackId: 'A' }, 'defend')
    const model = describeBattle(
      {
        ...initialAppState,
        status: { kind: 'match' },
        view: { ...createFixtureView(), battle: battle() },
      },
      chosen,
    )
    expect(model?.command).toEqual({
      type: 'battle.act',
      battleId: 'battle-1',
      stackId: 'A',
      action: { kind: 'defend' },
    })
  })

  it('needs a selected stack', () => {
    expect(chooseBattleAction(start, 'defend')).toBe(start)
  })
})

describe('reading a tap on the battlefield', () => {
  it('reads a tap on a hex with a stack as a stack tap', () => {
    expect(battleTapAt(battle(), { x: 3, y: 1 })).toEqual({
      kind: 'stack',
      stackId: 'B',
    })
  })

  it('reads a tap on an empty hex as a hex tap', () => {
    expect(battleTapAt(battle(), { x: 2, y: 2 })).toEqual({
      kind: 'hex',
      coord: { x: 2, y: 2 },
    })
  })
})

describe('describing the battle', () => {
  const appWith = (
    view: BattleView | undefined,
    overrides: Partial<AppState> = {},
  ): AppState => {
    const base = createFixtureView()
    const playerView = view === undefined ? base : { ...base, battle: view }
    return {
      ...initialAppState,
      status: { kind: 'match' },
      view: playerView,
      ...overrides,
    }
  }

  it('is null without a battle', () => {
    expect(describeBattle(appWith(undefined), start)).toBeNull()
  })

  it('shows the round, the level and the stacks that may act', () => {
    const model = describeBattle(appWith(battle()), start)
    expect(model).toMatchObject({
      round: 2,
      level: 4,
      actableStackIds: ['A', 'R'],
      pendingOpponentStackIds: ['B', 'E'],
      selected: null,
      command: null,
      blockedText: null,
    })
  })

  it('builds the battle.act command for Confirm', () => {
    const selected = tapBattle(
      battle(),
      { ...start, stackId: 'A' },
      { kind: 'hex', coord: { x: 2, y: 0 } },
      attackTypeOf,
    )
    const model = describeBattle(appWith(battle()), selected)
    expect(model?.command).toEqual({
      type: 'battle.act',
      battleId: 'battle-1',
      stackId: 'A',
      action: { kind: 'move', path: [{ x: 2, y: 0 }] },
    })
    expect(model?.draftPath).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 0 },
    ])
  })

  it('drops the selection when its stack may no longer act', () => {
    const selected = { ...start, stackId: 'A' }
    const acted = battle({ canAct: ['R'] })
    const model = describeBattle(appWith(acted), selected)
    expect(model?.selected).toBeNull()
    expect(model?.reachable).toEqual([])
  })

  it('blocks Confirm while offline', () => {
    const selected = chooseBattleAction({ ...start, stackId: 'A' }, 'wait')
    const offline = appWith(battle(), { status: { kind: 'reconnecting' } })
    const model = describeBattle(offline, selected)
    expect(model?.blockedText).toBe('You are not connected.')
  })

  it('blocks Confirm while a command waits for the server', () => {
    const selected = chooseBattleAction({ ...start, stackId: 'A' }, 'wait')
    const pending = appWith(battle(), {
      pending: {
        requestId: 'r1',
        command: {
          type: 'battle.act',
          battleId: 'battle-1',
          stackId: 'A',
          action: { kind: 'wait' },
        },
        viewVersion: 1,
      },
    })
    const model = describeBattle(pending, selected)
    expect(model?.blockedText).toBe('Waiting for the server…')
  })

  it('does not block a battle command when the world turn is already ended', () => {
    const base = createFixtureView()
    const ended = appWith(battle())
    const view = ended.view
    if (view === null) throw new Error('The fixture has no view')
    const readyView = {
      ...view,
      ownPlayer: { ...view.ownPlayer, ready: true },
    }
    const selected = chooseBattleAction({ ...start, stackId: 'A' }, 'wait')
    const model = describeBattle({ ...ended, view: readyView }, selected)
    expect(model?.blockedText).toBeNull()
    expect(base.ownPlayer.ready).toBe(false)
  })
})
