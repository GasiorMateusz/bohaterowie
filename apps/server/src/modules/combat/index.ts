import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'
import { notImplemented } from '../../kernel/index.js'

export interface CombatRules {
  unitStrength: Readonly<Record<UnitTypeId, number>>
  winnerLossPercent: number
  drawLossPercent: number
}

export interface CombatSideResult {
  /** Surviving units, without empty stacks. */
  army: Army
  /** Units lost, without empty stacks. */
  losses: UnitStack[]
}

export interface CombatResult {
  winner: 'attacker' | 'defender' | 'draw'
  attacker: CombatSideResult
  defender: CombatSideResult
}

export const armyStrength: (
  army: Army,
  unitStrength: CombatRules['unitStrength'],
) => number = () => notImplemented('combat.armyStrength')

/** The combat formula from section 1.2 of the execution plan. */
export const resolveCombat: (
  attacker: Army,
  defender: Army,
  rules: CombatRules,
) => CombatResult = () => notImplemented('combat.resolveCombat')
