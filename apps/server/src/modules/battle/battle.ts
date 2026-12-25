import type { Battlefield } from './battlefield.js'
import type { BattleStack } from './stack.js'

export type BattleSide = 'attacker' | 'defender'

export interface BattleAttacker {
  playerId: string
  heroId: string
}

/** A hero or the garrison of a town. */
export type BattleDefender =
  | { kind: 'hero'; playerId: string; heroId: string }
  | { kind: 'town'; playerId: string; townId: string }

export interface BattleResult {
  winner: BattleSide | null
  reason: 'annihilation' | 'roundLimit'
}

/** The aggregate of one running battle. Never sent to a client as is. */
export interface Battle {
  id: string
  attacker: BattleAttacker
  defender: BattleDefender
  battlefield: Battlefield
  stacks: BattleStack[]
  round: number
  level: number
  status: 'active' | 'won' | 'draw'
  result: BattleResult | null
  /** Stack ids that have a route, in the order their commands were accepted. */
  routeOrder: string[]
  rngState: string
}
