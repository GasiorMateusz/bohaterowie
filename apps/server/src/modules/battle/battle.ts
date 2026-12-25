import type { Battlefield } from './battlefield.js'
import type { StrikeRules } from './damage.js'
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
  reason: 'annihilation' | 'roundLimit' | 'retreat'
}

/** One event of the fight. Moves are not logged; the client describes these. */
export type BattleEvent =
  | {
      kind: 'strike'
      side: BattleSide
      unitTypeId: string
      targetUnitTypeId: string
      ranged: boolean
      damage: number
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
  /** Sides whose hero stands in a town, so they cannot retreat. */
  retreatBlocked: BattleSide[]
  /** Hero levels at the start; no entry for a garrison. */
  heroLevels: Partial<Record<BattleSide, number>>
  /** Every event so far, oldest first. */
  log: BattleEvent[]
  rngState: string
}

export interface BattleRules extends StrikeRules {
  roundLimit: number
}

export function createBattle(options: {
  id: string
  attacker: BattleAttacker
  defender: BattleDefender
  battlefield: Battlefield
  stacks: BattleStack[]
  schedule: { round: number; level: number }
  /** RNG state after the battlefield was generated. */
  rngState: string
  retreatBlocked?: BattleSide[]
  heroLevels?: Partial<Record<BattleSide, number>>
}): Battle {
  return {
    id: options.id,
    attacker: options.attacker,
    defender: options.defender,
    battlefield: options.battlefield,
    stacks: options.stacks,
    round: options.schedule.round,
    level: options.schedule.level,
    status: 'active',
    result: null,
    routeOrder: [],
    retreatBlocked: options.retreatBlocked ?? [],
    heroLevels: options.heroLevels ?? {},
    log: [],
    rngState: options.rngState,
  }
}
