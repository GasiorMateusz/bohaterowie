import type { Coord } from './entities.js'

export type BattleSide = 'attacker' | 'defender'

export type BattleAction =
  | { kind: 'move'; path: Coord[] }
  | { kind: 'attack'; targetStackId: string; path: Coord[] }
  | { kind: 'shoot'; targetStackId: string }
  | { kind: 'wait' }
  | { kind: 'defend' }
  | { kind: 'retreat' }

export interface BattleStackView {
  id: string
  side: BattleSide
  unitTypeId: string
  count: number
  health: number
  position: Coord
  /** Unit level, 0 to 3. */
  level: number
  /** Per unit, with the hero and level bonuses, without the Defend bonus. */
  damage: number
  defense: number
  /** Per unit, with the changes of the hero's artifacts. */
  unitHealth: number
  speed: number
  initiative: number
  hasActed: boolean
  isDefending: boolean
}

/** One event of the fight, as both players see it. Moves are not logged. */
export type BattleLogEntry =
  | {
      kind: 'strike'
      side: BattleSide
      unitTypeId: string
      targetUnitTypeId: string
      ranged: boolean
      /** Health the target lost; 0 for a miss. */
      damage: number
      /** Units the target lost; 0 for a miss. */
      losses: number
    }
  | {
      kind: 'action'
      side: BattleSide
      unitTypeId: string
      action: 'wait' | 'defend'
    }
  | { kind: 'retreat'; side: BattleSide }
  | { kind: 'round'; round: number }

export interface BattleView {
  battleId: string
  round: number
  /** 0..5, the current initiative level. */
  level: number
  status: 'active' | 'won' | 'draw'
  viewerSide: BattleSide
  battlefield: {
    size: number
    /** Axial coordinates. */
    impassable: Coord[]
  }
  stacks: BattleStackView[]
  /** Both heroes' levels; no entry for a garrison. */
  heroLevels: Partial<Record<BattleSide, number>>
  /** Stack ids the viewer may command now. */
  canAct: string[]
  /** Opponent stacks that have not acted this round. */
  pendingOpponentStackIds: string[]
  /** Only for stack ids in canAct. */
  legal: Record<string, { moves: Coord[]; targets: string[] }>
  /** Every event so far, oldest first. */
  log: BattleLogEntry[]
  /** Set when status is won or draw. */
  result?: {
    winner: BattleSide | null
    reason: 'annihilation' | 'roundLimit' | 'retreat'
  }
}
