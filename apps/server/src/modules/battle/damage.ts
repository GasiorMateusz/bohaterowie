import type { RandomSource } from '../../kernel/index.js'
import {
  damageStack,
  effectiveProfile,
  type BattleStack,
  type UnitCombatProfile,
} from './stack.js'

export interface StrikeRules {
  defendBonus: number
  missPercent: number
  criticalPercent: number
  criticalDamagePercent: number
}

/** The unit's defense, the hero bonus, and the Defend bonus while defending. */
export function effectiveDefense(
  stack: BattleStack,
  profile: UnitCombatProfile,
  rules: StrikeRules,
): number {
  const defend = stack.isDefending ? rules.defendBonus : 0
  return effectiveProfile(stack, profile).defense + defend
}

/**
 * Damage of one strike: units × max(1, strength − defense), then a miss (no
 * damage) or a critical hit, rounded down. One random draw decides it.
 */
export function strikeDamage(
  attacker: BattleStack,
  attackerProfile: UnitCombatProfile,
  target: BattleStack,
  targetProfile: UnitCombatProfile,
  rules: StrikeRules,
  random: RandomSource,
): number {
  const base =
    attacker.count *
    Math.max(
      1,
      effectiveProfile(attacker, attackerProfile).damageStrength -
        effectiveDefense(target, targetProfile, rules),
    )
  const roll = random.integer(1, 100)
  if (roll <= rules.missPercent) return 0
  if (roll > 100 - rules.criticalPercent) {
    return Math.floor((base * rules.criticalDamagePercent) / 100)
  }
  return base
}

/** Applies one strike; the result is null when the target was wiped out. */
export function strike(
  attacker: BattleStack,
  attackerProfile: UnitCombatProfile,
  target: BattleStack,
  targetProfile: UnitCombatProfile,
  rules: StrikeRules,
  random: RandomSource,
): BattleStack | null {
  const damage = strikeDamage(
    attacker,
    attackerProfile,
    target,
    targetProfile,
    rules,
    random,
  )
  return damageStack(target, targetProfile, damage)
}
