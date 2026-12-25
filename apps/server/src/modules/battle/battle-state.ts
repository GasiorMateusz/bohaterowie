import type { RandomSource } from '../../kernel/index.js'
import type { Battle, BattleRules } from './battle.js'
import type { HexCoord } from './hex-geometry.js'
import { advanceSchedule } from './initiative.js'
import { strike } from './damage.js'
import { logEvent, strikeEvent } from './battle-log.js'
import type { BattleStack, UnitCombatProfile } from './stack.js'

export type Profiles = Readonly<Record<string, UnitCombatProfile>>

export function profileFor(
  profiles: Profiles,
  unitTypeId: string,
): UnitCombatProfile {
  const profile = profiles[unitTypeId]
  if (!profile) throw new Error(`No combat profile for ${unitTypeId}`)
  return profile
}

export function findStack(
  battle: Battle,
  stackId: string,
): BattleStack | undefined {
  return battle.stacks.find((stack) => stack.id === stackId)
}

/** Hexes taken by other stacks; the mover's own hex is free to leave. */
export function occupiedBy(battle: Battle, stackId: string): HexCoord[] {
  return battle.stacks
    .filter((stack) => stack.id !== stackId)
    .map((stack) => stack.position)
}

/** Replaces a stack by id, or removes it when `next` is null. */
export function putStack(
  battle: Battle,
  stackId: string,
  next: BattleStack | null,
): Battle {
  const stacks =
    next === null
      ? battle.stacks.filter((stack) => stack.id !== stackId)
      : battle.stacks.map((stack) => (stack.id === stackId ? next : stack))
  const routeOrder =
    next === null || next.route === null
      ? battle.routeOrder.filter((id) => id !== stackId)
      : battle.routeOrder
  return { ...battle, stacks, routeOrder }
}

/**
 * A melee or ranged hit. A surviving target that has not yet struck back in
 * this round strikes back at a surviving attacker (FR-011a). Ranged shots pass
 * `strikeBack: false`.
 */
export function hit(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
  random: RandomSource,
  attackerId: string,
  targetId: string,
  options: { strikeBack: boolean },
): Battle {
  const attacker = findStack(battle, attackerId)
  const target = findStack(battle, targetId)
  if (!attacker || !target) throw new Error('A hit needs two living stacks')
  const attackerProfile = profileFor(profiles, attacker.unitTypeId)
  const targetProfile = profileFor(profiles, target.unitTypeId)
  const survivor = strike(
    attacker,
    attackerProfile,
    target,
    targetProfile,
    rules,
    random,
  )
  const next = logEvent(
    putStack(battle, targetId, survivor),
    strikeEvent(attacker, attackerProfile, target, survivor),
  )
  if (survivor === null || !options.strikeBack || target.hasStruckBack)
    return next

  const struck = { ...survivor, hasStruckBack: true }
  const withStruck = putStack(next, targetId, struck)
  const attackerAfter = findStack(withStruck, attackerId)
  if (!attackerAfter) return withStruck
  const back = strike(
    struck,
    targetProfile,
    attackerAfter,
    attackerProfile,
    rules,
    random,
  )
  return logEvent(
    putStack(withStruck, attackerId, back),
    strikeEvent(struck, targetProfile, attackerAfter, back),
  )
}

/** Whether a side still has a living stack. */
function alive(battle: Battle, side: BattleStack['side']): boolean {
  return battle.stacks.some((stack) => stack.side === side)
}

/**
 * Moves the schedule on as far as the stacks allow, then decides the outcome.
 * Annihilation ends at once; a round past the limit is a draw.
 */
export function finish(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
): Battle {
  const attackersLeft = alive(battle, 'attacker')
  const defendersLeft = alive(battle, 'defender')
  if (!attackersLeft || !defendersLeft) {
    // Both sides can fall in one exchange; that is a draw.
    const winner =
      attackersLeft === defendersLeft
        ? null
        : attackersLeft
          ? 'attacker'
          : 'defender'
    return {
      ...battle,
      status: winner === null ? 'draw' : 'won',
      result: { winner, reason: 'annihilation' },
      routeOrder: [],
    }
  }
  const moved = advanceSchedule(
    { round: battle.round, level: battle.level },
    battle.stacks,
    profiles,
  )
  if (moved.schedule.round > rules.roundLimit) {
    return {
      ...battle,
      stacks: moved.stacks,
      round: rules.roundLimit,
      status: 'draw',
      result: { winner: null, reason: 'roundLimit' },
      routeOrder: [],
    }
  }
  const next = {
    ...battle,
    stacks: moved.stacks,
    round: moved.schedule.round,
    level: moved.schedule.level,
  }
  return moved.schedule.round === battle.round
    ? next
    : logEvent(next, { kind: 'round', round: moved.schedule.round })
}
