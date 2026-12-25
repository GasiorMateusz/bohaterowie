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
  hasActed: boolean
  isDefending: boolean
}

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
  /** Stack ids the viewer may command now. */
  canAct: string[]
  /** Opponent stacks that have not acted this round. */
  pendingOpponentStackIds: string[]
  /** Only for stack ids in canAct. */
  legal: Record<string, { moves: Coord[]; targets: string[] }>
  /** Set when status is won or draw. */
  result?: {
    winner: BattleSide | null
    reason: 'annihilation' | 'roundLimit' | 'retreat'
  }
}
