import type {
  BattleAction,
  BattleStackView,
  BattleView,
  ClientCommand,
  Coord,
} from '@heroes/shared'
import type { AppState } from '../../session/index.js'
import { describeBattleLog } from './battle-log-view-model.js'

/** What the player has chosen on the battlefield. Nothing here is sent yet. */
export interface BattleSelection {
  stackId: string | null
  /** A chosen action that waits for Confirm. */
  draft: BattleAction | null
  /** A melee attack that several hexes allow; the player picks the hex. */
  attackChoice: { targetStackId: string; hexes: Coord[] } | null
  /** The last stack the player tapped, own or enemy; its details are shown. */
  inspectedStackId: string | null
}

export const noBattleSelection: BattleSelection = {
  stackId: null,
  draft: null,
  attackChoice: null,
  inspectedStackId: null,
}

export type BattleTap =
  { kind: 'stack'; stackId: string } | { kind: 'hex'; coord: Coord }

/** The attack type of a unit; the client reads it from the display balance. */
export type AttackTypeOf = (
  unitTypeId: string,
) => 'melee' | 'ranged' | undefined

export interface BattleModel {
  round: number
  level: number
  status: BattleView['status']
  result: BattleView['result'] | null
  viewerSide: BattleView['viewerSide']
  heroLevels: BattleView['heroLevels']
  actableStackIds: readonly string[]
  pendingOpponentStackIds: readonly string[]
  selected: BattleStackView | null
  /** Hexes the selected stack may move to. */
  reachable: readonly Coord[]
  /** Enemy stacks the selected stack may attack or shoot now. */
  targetStackIds: readonly string[]
  /** Hexes next to the chosen melee target that the player may pick. */
  attackHexes: readonly Coord[]
  draft: BattleAction | null
  /** The path of the draft, from the stack's position; for drawing only. */
  draftPath: readonly Coord[]
  /** The latest fight events, oldest first; see describeBattleLog. */
  logLines: readonly string[]
  /** The command for Confirm, or null when there is no draft. */
  command: Extract<ClientCommand, { type: 'battle.act' }> | null
  /** Why Confirm cannot send now; null when it can. */
  blockedText: string | null
  /** The stack whose details the player opened, own or enemy. */
  inspected: BattleStackView | null
}

const neighbourOffsets: readonly Coord[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
]

/**
 * Applies one tap to the selection. The server decides what is legal; this
 * only offers the moves and targets that the server listed for the selected
 * stack. A tap that does not fit changes nothing.
 */
export function tapBattle(
  battle: BattleView,
  selection: BattleSelection,
  tap: BattleTap,
  attackTypeOf: AttackTypeOf,
): BattleSelection {
  const next = applyTap(battle, selection, tap, attackTypeOf)
  return tap.kind === 'stack'
    ? { ...next, inspectedStackId: tap.stackId }
    : next
}

function applyTap(
  battle: BattleView,
  selection: BattleSelection,
  tap: BattleTap,
  attackTypeOf: AttackTypeOf,
): BattleSelection {
  if (tap.kind === 'stack') {
    if (battle.canAct.includes(tap.stackId)) {
      return { ...noBattleSelection, stackId: tap.stackId }
    }
    return tapEnemy(battle, selection, tap.stackId, attackTypeOf)
  }
  const selected = selectedOf(battle, selection)
  if (selection.attackChoice !== null) {
    const { targetStackId, hexes } = selection.attackChoice
    if (!hexes.some((hex) => sameHex(hex, tap.coord))) return selection
    return {
      ...selection,
      draft: {
        kind: 'attack',
        targetStackId,
        path: pathWithin(selected, legalMoves(battle, selected), tap.coord),
      },
      attackChoice: null,
    }
  }
  if (selected === null) return selection
  const moves = legalMoves(battle, selected)
  if (!moves.some((hex) => sameHex(hex, tap.coord))) return selection
  return {
    ...selection,
    draft: {
      kind: 'move',
      path: pathWithin(selected, moves, tap.coord),
    },
  }
}

function tapEnemy(
  battle: BattleView,
  selection: BattleSelection,
  targetStackId: string,
  attackTypeOf: AttackTypeOf,
): BattleSelection {
  const selected = selectedOf(battle, selection)
  const legal = selected ? battle.legal[selected.id] : undefined
  if (selected === null || legal === undefined) return selection
  if (!legal.targets.includes(targetStackId)) return selection
  const target = battle.stacks.find(({ id }) => id === targetStackId)
  if (target === undefined) return selection

  if (attackTypeOf(selected.unitTypeId) === 'ranged') {
    return {
      ...selection,
      draft: { kind: 'shoot', targetStackId },
      attackChoice: null,
    }
  }
  const moves = legalMoves(battle, selected)
  const standing = [selected.position, ...moves]
  const hexes = standing.filter((hex) => isNextTo(hex, target.position))
  // Standing next to the target needs no movement at all.
  if (hexes.some((hex) => sameHex(hex, selected.position))) {
    return {
      ...selection,
      draft: { kind: 'attack', targetStackId, path: [] },
      attackChoice: null,
    }
  }
  if (hexes.length === 0) return selection
  if (hexes.length > 1) {
    return {
      ...selection,
      draft: null,
      attackChoice: { targetStackId, hexes },
    }
  }
  const [only] = hexes
  if (only === undefined) return selection
  return {
    ...selection,
    draft: {
      kind: 'attack',
      targetStackId,
      path: pathWithin(selected, moves, only),
    },
    attackChoice: null,
  }
}

/** Waiting and defending need no tap, only the Confirm of the chosen action. */
export function chooseBattleAction(
  selection: BattleSelection,
  kind: 'wait' | 'defend' | 'retreat',
): BattleSelection {
  if (selection.stackId === null) return selection
  const draft: BattleAction = kind === 'wait' ? { kind: 'wait' } : { kind }
  return { ...selection, draft, attackChoice: null }
}

/** A tap on a hex with a stack on it is a stack tap; any other is a hex tap. */
export function battleTapAt(battle: BattleView, coord: Coord): BattleTap {
  const occupant = battle.stacks.find(
    ({ position }) => position.x === coord.x && position.y === coord.y,
  )
  return occupant === undefined
    ? { kind: 'hex', coord }
    : { kind: 'stack', stackId: occupant.id }
}

/**
 * Builds the view model for the screen. `null` when no battle is shown. The
 * selection is dropped when its stack may no longer act.
 */
export function describeBattle(
  app: AppState,
  selection: BattleSelection,
): BattleModel | null {
  const battle = app.view?.battle
  if (battle === undefined) return null
  const live: BattleSelection = battle.canAct.includes(selection.stackId ?? '')
    ? selection
    : { ...noBattleSelection, inspectedStackId: selection.inspectedStackId }
  const selected = selectedOf(battle, live)
  const legal = selected ? battle.legal[selected.id] : undefined
  const draftPath = draftPathOf(live.draft, selected)
  const command =
    live.draft === null || selected === null
      ? null
      : {
          type: 'battle.act' as const,
          battleId: battle.battleId,
          stackId: selected.id,
          action: live.draft,
        }
  return {
    round: battle.round,
    level: battle.level,
    status: battle.status,
    result: battle.result ?? null,
    viewerSide: battle.viewerSide,
    heroLevels: battle.heroLevels,
    actableStackIds: battle.canAct,
    pendingOpponentStackIds: battle.pendingOpponentStackIds,
    selected,
    reachable: legal?.moves ?? [],
    targetStackIds: legal?.targets ?? [],
    attackHexes: live.attackChoice?.hexes ?? [],
    draft: live.draft,
    draftPath,
    command,
    blockedText: blockedText(app, command !== null),
    logLines: describeBattleLog(battle.log, battle.viewerSide),
    inspected:
      battle.stacks.find(({ id }) => id === live.inspectedStackId) ?? null,
  }
}

function blockedText(app: AppState, hasCommand: boolean): string | null {
  if (!hasCommand) return null
  if (app.status.kind !== 'match') return 'You are not connected.'
  if (app.pending !== null) return 'Waiting for the server…'
  return null
}

function selectedOf(
  battle: BattleView,
  selection: BattleSelection,
): BattleStackView | null {
  if (selection.stackId === null) return null
  if (!battle.canAct.includes(selection.stackId)) return null
  return battle.stacks.find(({ id }) => id === selection.stackId) ?? null
}

function legalMoves(
  battle: BattleView,
  stack: BattleStackView | null,
): Coord[] {
  if (stack === null) return []
  return battle.legal[stack.id]?.moves ?? []
}

function draftPathOf(
  draft: BattleAction | null,
  selected: BattleStackView | null,
): readonly Coord[] {
  if (draft === null || selected === null) return []
  if (draft.kind === 'move' || draft.kind === 'attack') {
    return [selected.position, ...draft.path]
  }
  return []
}

/**
 * The shortest walk from `from` to `to` through the hexes in `allowed`, without
 * the start. Every hex that the server lists as reachable is reached within the
 * speed, so the walk inside that set is within it too.
 */
function pathWithin(
  from: BattleStackView | null,
  allowed: readonly Coord[],
  to: Coord,
): Coord[] {
  if (from === null) return []
  if (sameHex(from.position, to)) return []
  const open = new Set(allowed.map(key))
  const parent = new Map<string, Coord>()
  const seen = new Set([key(from.position)])
  const queue: Coord[] = [from.position]
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]
    if (current === undefined) break
    for (const next of neighbours(current)) {
      const nextKey = key(next)
      if (seen.has(nextKey) || !open.has(nextKey)) continue
      seen.add(nextKey)
      parent.set(nextKey, current)
      if (sameHex(next, to)) return rebuild(parent, from.position, to)
      queue.push(next)
    }
  }
  return []
}

function rebuild(
  parent: ReadonlyMap<string, Coord>,
  start: Coord,
  goal: Coord,
): Coord[] {
  const path: Coord[] = []
  let step: Coord | undefined = goal
  while (step !== undefined && !sameHex(step, start)) {
    path.unshift(step)
    step = parent.get(key(step))
  }
  return path
}

function neighbours(hex: Coord): Coord[] {
  return neighbourOffsets.map((offset) => ({
    x: hex.x + offset.x,
    y: hex.y + offset.y,
  }))
}

function isNextTo(a: Coord, b: Coord): boolean {
  return neighbours(a).some((hex) => sameHex(hex, b))
}

function sameHex(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y
}

function key(hex: Coord): string {
  return `${hex.x},${hex.y}`
}
