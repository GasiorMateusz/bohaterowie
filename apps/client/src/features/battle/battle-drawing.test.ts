import type { BattleStackView, BattleView, Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { initialAppState, type AppState } from '../../session/app-state.js'
import { createFixtureView } from '../../dev/fixture-view.js'
import { drawBattle, type HexMark } from './battle-drawing.js'
import {
  describeBattle,
  noBattleSelection,
  tapBattle,
  type AttackTypeOf,
  type BattleSelection,
} from './battle-view-model.js'

const attackTypeOf: AttackTypeOf = (unitTypeId) =>
  unitTypeId === 'archer' ? 'ranged' : 'melee'

function stack(
  id: string,
  side: BattleStackView['side'],
  unitTypeId: string,
  position: Coord,
  overrides: Partial<BattleStackView> = {},
): BattleStackView {
  return {
    id,
    side,
    unitTypeId,
    count: 4,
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
    ...overrides,
  }
}

/** A 4 by 4 field with one impassable hex at (2,1). */
function battle(): BattleView {
  return {
    battleId: 'battle-1',
    round: 1,
    level: 5,
    status: 'active',
    viewerSide: 'attacker',
    log: [],
    heroLevels: {},
    battlefield: { size: 4, impassable: [{ x: 2, y: 1 }] },
    stacks: [
      stack('A', 'attacker', 'militia', { x: 1, y: 2 }),
      stack('D', 'attacker', 'militia', { x: 0, y: 3 }, { isDefending: true }),
      stack('B', 'defender', 'militia', { x: 3, y: 0 }, { hasActed: true }),
    ],
    canAct: ['A'],
    pendingOpponentStackIds: [],
    legal: {
      A: {
        moves: [
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        targets: ['B'],
      },
    },
  }
}

function appWith(view: BattleView): AppState {
  return {
    ...initialAppState,
    status: { kind: 'match' },
    view: { ...createFixtureView(), battle: view },
  }
}

function drawingOf(selection: BattleSelection, view = battle()) {
  const model = describeBattle(appWith(view), selection)
  if (model === null) throw new Error('No battle model')
  return drawBattle(view, model)
}

function markAt(
  drawing: ReturnType<typeof drawingOf>,
  coord: Coord,
): HexMark | undefined {
  return drawing.hexes.find(
    (hex) => hex.coord.x === coord.x && hex.coord.y === coord.y,
  )?.mark
}

describe('drawing the battlefield', () => {
  it('paints every hex of the board', () => {
    expect(drawingOf(noBattleSelection).hexes).toHaveLength(16)
  })

  it('marks the impassable hexes', () => {
    expect(markAt(drawingOf(noBattleSelection), { x: 2, y: 1 })).toBe(
      'impassable',
    )
  })

  it('marks the hexes the selected stack may reach and the selected stack', () => {
    const drawing = drawingOf({ ...noBattleSelection, stackId: 'A' })
    expect(markAt(drawing, { x: 1, y: 1 })).toBe('reachable')
    expect(markAt(drawing, { x: 0, y: 1 })).toBe('reachable')
    expect(markAt(drawing, { x: 1, y: 2 })).toBe('selected')
  })

  it('marks the walk of a chosen move, without its start', () => {
    const chosen = tapBattle(
      battle(),
      { ...noBattleSelection, stackId: 'A' },
      { kind: 'hex', coord: { x: 1, y: 1 } },
      attackTypeOf,
    )
    const drawing = drawingOf(chosen)
    expect(markAt(drawing, { x: 1, y: 1 })).toBe('path')
    expect(markAt(drawing, { x: 1, y: 2 })).toBe('selected')
  })

  it('shows the stacks with their state and the targets of the selected stack', () => {
    const drawing = drawingOf({ ...noBattleSelection, stackId: 'A' })
    expect(drawing.stacks).toEqual([
      expect.objectContaining({
        id: 'A',
        actable: true,
        selected: true,
        targetable: false,
      }),
      expect.objectContaining({
        id: 'D',
        actable: false,
        isDefending: true,
        targetable: false,
      }),
      expect.objectContaining({
        id: 'B',
        side: 'defender',
        hasActed: true,
        targetable: true,
      }),
    ])
  })

  it('marks the hexes from which a melee target can be struck', () => {
    // B at (1,2) can be struck from three of the hexes A may reach.
    const view = battle()
    const near: BattleView = {
      ...view,
      stacks: view.stacks.map((item) =>
        item.id === 'B' ? { ...item, position: { x: 1, y: 2 } } : item,
      ),
      legal: {
        A: {
          moves: [
            { x: 1, y: 1 },
            { x: 0, y: 2 },
            { x: 2, y: 2 },
          ],
          targets: ['B'],
        },
      },
    }
    const picking = tapBattle(
      near,
      { ...noBattleSelection, stackId: 'A' },
      { kind: 'stack', stackId: 'B' },
      attackTypeOf,
    )
    const drawing = drawingOf(picking, near)
    expect(markAt(drawing, { x: 1, y: 1 })).toBe('attackHex')
    expect(markAt(drawing, { x: 2, y: 2 })).toBe('attackHex')
  })
})
