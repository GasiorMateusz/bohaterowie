import type { BattleView, BattleStackView, Coord } from '@heroes/shared'
import type { BattleModel } from './battle-view-model.js'

/** The one look of a hex; the strongest applicable mark wins. */
export type HexMark =
  'impassable' | 'selected' | 'attackHex' | 'path' | 'reachable' | 'open'

export interface HexDrawing {
  coord: Coord
  mark: HexMark
}

export interface StackDrawing {
  id: string
  side: BattleStackView['side']
  unitTypeId: string
  count: number
  position: Coord
  /** The viewer may command it now. */
  actable: boolean
  hasActed: boolean
  isDefending: boolean
  selected: boolean
  /** The selected stack may attack or shoot it now. */
  targetable: boolean
}

export interface BattleDrawing {
  size: number
  hexes: HexDrawing[]
  stacks: StackDrawing[]
}

/** Everything the battle screen paints, computed from the view and the model. */
export function drawBattle(
  battle: BattleView,
  model: BattleModel,
): BattleDrawing {
  const { size, impassable } = battle.battlefield
  const blocked = new Set(impassable.map(key))
  const reachable = new Set(model.reachable.map(key))
  const attackHexes = new Set(model.attackHexes.map(key))
  const path = new Set(model.draftPath.slice(1).map(key))
  const selectedId = model.selected?.id ?? null
  const selectedCell = model.selected ? key(model.selected.position) : null
  const targets = new Set(model.targetStackIds)
  const actable = new Set(model.actableStackIds)

  const hexes: HexDrawing[] = []
  for (let r = 0; r < size; r++) {
    for (let q = 0; q < size; q++) {
      const coord = { x: q, y: r }
      const mark = markOf(key(coord), {
        blocked,
        selected: selectedCell,
        attackHexes,
        path,
        reachable,
      })
      hexes.push({ coord, mark })
    }
  }

  const stacks: StackDrawing[] = battle.stacks.map((stack) => ({
    id: stack.id,
    side: stack.side,
    unitTypeId: stack.unitTypeId,
    count: stack.count,
    position: stack.position,
    actable: actable.has(stack.id),
    hasActed: stack.hasActed,
    isDefending: stack.isDefending,
    selected: stack.id === selectedId,
    targetable: targets.has(stack.id),
  }))
  return { size, hexes, stacks }
}

interface Marks {
  blocked: ReadonlySet<string>
  selected: string | null
  attackHexes: ReadonlySet<string>
  path: ReadonlySet<string>
  reachable: ReadonlySet<string>
}

function markOf(cell: string, marks: Marks): HexMark {
  if (marks.blocked.has(cell)) return 'impassable'
  if (marks.selected === cell) return 'selected'
  if (marks.attackHexes.has(cell)) return 'attackHex'
  if (marks.path.has(cell)) return 'path'
  if (marks.reachable.has(cell)) return 'reachable'
  return 'open'
}

function key(hex: Coord): string {
  return `${hex.x},${hex.y}`
}
