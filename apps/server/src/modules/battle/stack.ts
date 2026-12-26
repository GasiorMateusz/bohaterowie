import type { HexCoord } from './hex-geometry.js'

/** Combat values of one unit type, passed in by the caller (no config import). */
export type UnitCombatProfile = {
  initiative: number
  unitHealth: number
  damageStrength: number
  defense: number
  speed: number
} & ({ attackType: 'melee' } | { attackType: 'ranged'; range: number })

/** The highest initiative level; battles open there. */
export const maxInitiative = 5

export type BattleSide = 'attacker' | 'defender'

/** A planned walk: the remaining path and, for melee, the stack to attack on arrival. */
export interface StackRoute {
  path: HexCoord[]
  stepsLeft: number
  targetStackId?: string
}

export interface BattleStack {
  id: string
  side: BattleSide
  unitTypeId: string
  /** Living units; derived from health. */
  count: number
  /** Total remaining health of the whole stack. */
  health: number
  position: HexCoord
  /** Added to every unit of the stack, from its hero and its level. */
  damageBonus: number
  defenseBonus: number
  healthBonus: number
  speedBonus: number
  initiativeBonus: number
  /** Unit level, fixed when the battle starts. */
  level: number
  hasActed: boolean
  hasStruckBack: boolean
  isDefending: boolean
  route: StackRoute | null
}

export function createStack(options: {
  id: string
  side: BattleSide
  unitTypeId: string
  count: number
  position: HexCoord
  profile: UnitCombatProfile
  damageBonus?: number
  defenseBonus?: number
  healthBonus?: number
  speedBonus?: number
  initiativeBonus?: number
  level?: number
}): BattleStack {
  const { count, profile } = options
  const stack: BattleStack = {
    id: options.id,
    side: options.side,
    unitTypeId: options.unitTypeId,
    count,
    health: 0,
    position: options.position,
    damageBonus: options.damageBonus ?? 0,
    defenseBonus: options.defenseBonus ?? 0,
    healthBonus: options.healthBonus ?? 0,
    speedBonus: options.speedBonus ?? 0,
    initiativeBonus: options.initiativeBonus ?? 0,
    level: options.level ?? 0,
    hasActed: false,
    hasStruckBack: false,
    isDefending: false,
    route: null,
  }
  return {
    ...stack,
    health: count * effectiveProfile(stack, profile).unitHealth,
  }
}

/**
 * The unit's values with the changes of the stack's hero. Damage, health and
 * speed stay at 1 or more, defense at 0 or more, and initiative in 0..5. Pass
 * the unit's own profile: the changes must not be added twice.
 */
export function effectiveProfile(
  stack: BattleStack,
  profile: UnitCombatProfile,
): UnitCombatProfile {
  return {
    ...profile,
    damageStrength: Math.max(1, profile.damageStrength + stack.damageBonus),
    defense: Math.max(0, profile.defense + stack.defenseBonus),
    unitHealth: Math.max(1, profile.unitHealth + stack.healthBonus),
    speed: Math.max(1, profile.speed + stack.speedBonus),
    initiative: Math.min(
      maxInitiative,
      Math.max(0, profile.initiative + stack.initiativeBonus),
    ),
  }
}

/**
 * Removes damage from the stack's total health. Units die as health falls;
 * overkill is lost. Returns null when the stack is wiped out.
 */
export function damageStack(
  stack: BattleStack,
  profile: UnitCombatProfile,
  damage: number,
): BattleStack | null {
  const health = Math.max(0, stack.health - Math.max(0, damage))
  if (health === 0) return null
  return {
    ...stack,
    health,
    count: Math.ceil(health / effectiveProfile(stack, profile).unitHealth),
  }
}
