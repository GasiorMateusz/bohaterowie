import type { RandomSource } from '../../kernel/index.js'
import { createBattle, type Battle, type BattleRules } from './battle.js'
import type { Battlefield } from './battlefield.js'
import type { HexCoord } from './hex-geometry.js'
import { startSchedule } from './initiative.js'
import {
  createStack,
  type BattleSide,
  type UnitCombatProfile,
} from './stack.js'

/** Test-only values for the three unit types (melee militia, ranged archer, melee knight). */
export const profiles: Record<string, UnitCombatProfile> = {
  militia: {
    initiative: 1,
    unitHealth: 10,
    damageStrength: 2,
    defense: 1,
    speed: 3,
    attackType: 'melee',
  },
  archer: {
    initiative: 2,
    unitHealth: 8,
    damageStrength: 3,
    defense: 1,
    speed: 2,
    attackType: 'ranged',
    range: 4,
  },
  knight: {
    initiative: 4,
    unitHealth: 30,
    damageStrength: 8,
    defense: 4,
    speed: 4,
    attackType: 'melee',
  },
}

export const rules: BattleRules = {
  defendBonus: 1,
  missPercent: 10,
  criticalPercent: 10,
  criticalDamagePercent: 150,
  roundLimit: 30,
}

/** Returns the given rolls in order, then 50 (no miss, no critical). */
export function scripted(...rolls: number[]): RandomSource {
  let index = 0
  return {
    integer: () => {
      const roll = rolls[index] ?? 50
      index += 1
      return roll
    },
    state: () => `scripted-${index}`,
  }
}

export function stack(
  id: string,
  side: BattleSide,
  unitTypeId: string,
  count: number,
  position: HexCoord,
) {
  const profile = profiles[unitTypeId]
  if (!profile) throw new Error(`no test profile for ${unitTypeId}`)
  return createStack({ id, side, unitTypeId, count, position, profile })
}

export const emptyField: Battlefield = { size: 8, impassable: [] }

/** A battle that is already on its first level, with no obstacles. */
export function battleOf(
  stacks: ReturnType<typeof stack>[],
  field: Battlefield = emptyField,
  overrides: Partial<BattleRules> = {},
): Battle {
  const started = startSchedule(stacks, profiles)
  const battle = createBattle({
    id: 'battle-1',
    attacker: { playerId: 'a', heroId: 'h-a' },
    defender: { kind: 'hero', playerId: 'b', heroId: 'h-b' },
    battlefield: field,
    stacks: started.stacks,
    schedule: started.schedule,
    rngState: '00000001',
  })
  return { ...battle, ...overrides, status: 'active' }
}

export const ruleSet = (overrides: Partial<BattleRules> = {}): BattleRules => ({
  ...rules,
  ...overrides,
})
