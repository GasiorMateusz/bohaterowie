import type { HexCoord } from './hex-geometry.js'

/** Combat values of one unit type, passed in by the caller (no config import). */
export type UnitCombatProfile = {
  initiative: number
  unitHealth: number
  damageStrength: number
  defense: number
  speed: number
} & ({ attackType: 'melee' } | { attackType: 'ranged'; range: number })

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
  /** Unit level and its speed boost, fixed when the battle starts. */
  level: number
  speedBonus: number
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
  level?: number
  speedBonus?: number
}): BattleStack {
  const { count, profile } = options
  return {
    id: options.id,
    side: options.side,
    unitTypeId: options.unitTypeId,
    count,
    health: count * profile.unitHealth,
    position: options.position,
    damageBonus: options.damageBonus ?? 0,
    defenseBonus: options.defenseBonus ?? 0,
    level: options.level ?? 0,
    speedBonus: options.speedBonus ?? 0,
    hasActed: false,
    hasStruckBack: false,
    isDefending: false,
    route: null,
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
    count: Math.ceil(health / profile.unitHealth),
  }
}
