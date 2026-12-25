import type { BalanceConfig } from '../../config/balance.js'
import type { UnitCombatProfile } from '../../modules/battle/index.js'

/** Maps the validated balance to the domain's unit profiles. */
export function combatProfiles(
  balance: BalanceConfig,
): Record<string, UnitCombatProfile> {
  return Object.fromEntries(
    Object.entries(balance.units).map(([unitTypeId, unit]) => {
      const battle = unit.battle
      const common = {
        initiative: battle.initiative,
        unitHealth: battle.health,
        damageStrength: battle.damageStrength,
        defense: battle.defense,
        speed: battle.speed,
      }
      const profile: UnitCombatProfile =
        battle.attackType === 'ranged'
          ? { ...common, attackType: 'ranged', range: battle.range }
          : { ...common, attackType: 'melee' }
      return [unitTypeId, profile]
    }),
  )
}
