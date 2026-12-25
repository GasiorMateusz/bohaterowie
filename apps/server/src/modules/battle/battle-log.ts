import type { Battle, BattleEvent } from './battle.js'
import type { BattleStack, UnitCombatProfile } from './stack.js'

export function logEvent(battle: Battle, event: BattleEvent): Battle {
  return { ...battle, log: [...battle.log, event] }
}

/**
 * The event of one strike; `survivor` is null when the target was wiped out.
 * Damage is capped at the target's health, so overkill is not counted.
 */
export function strikeEvent(
  attacker: BattleStack,
  attackerProfile: UnitCombatProfile,
  target: BattleStack,
  survivor: BattleStack | null,
): BattleEvent {
  return {
    kind: 'strike',
    side: attacker.side,
    unitTypeId: attacker.unitTypeId,
    targetUnitTypeId: target.unitTypeId,
    ranged: attackerProfile.attackType === 'ranged',
    damage: target.health - (survivor?.health ?? 0),
    losses: target.count - (survivor?.count ?? 0),
  }
}
