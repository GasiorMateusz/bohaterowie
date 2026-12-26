import {
  effectiveProfile,
  maxInitiative,
  type BattleStack,
  type UnitCombatProfile,
} from './stack.js'

/** Schedule of one battle: the current round and initiative level. */
export interface Schedule {
  round: number
  level: number
}

export function initiativeOf(
  stack: BattleStack,
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): number {
  return effectiveProfile(stack, profileOf(stack, profiles)).initiative
}

function profileOf(
  stack: BattleStack,
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): UnitCombatProfile {
  const profile = profiles[stack.unitTypeId]
  if (!profile) throw new Error(`No combat profile for ${stack.unitTypeId}`)
  return profile
}

/** Stacks of the level that may still act this round. */
export function actableStacks(
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  level: number,
): BattleStack[] {
  return stacks.filter(
    (stack) => !stack.hasActed && initiativeOf(stack, profiles) === level,
  )
}

/** A level stays open while one of its stacks can act or is still walking. */
function levelIsOpen(
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  level: number,
): boolean {
  return stacks.some(
    (stack) =>
      initiativeOf(stack, profiles) === level &&
      (!stack.hasActed || stack.route !== null),
  )
}

function hasSide(stacks: readonly BattleStack[], side: BattleStack['side']) {
  return stacks.some((stack) => stack.side === side)
}

/**
 * Opens the first level of a battle: the highest level with an actable stack
 * of round 1. Stacks start unacted and undefended.
 */
export function startSchedule(
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): { schedule: Schedule; stacks: BattleStack[] } {
  const levels = stacks.map((stack) => initiativeOf(stack, profiles))
  const level = Math.max(...levels)
  return {
    schedule: { round: 1, level },
    stacks: stacks.map((stack) => ({ ...stack, hasStruckBack: false })),
  }
}

/**
 * Closes levels that have no more actions and opens the next one. Stacks of
 * an opened level lose Defend. Level 0 closing starts a new round at level 5
 * with every stack reset. Stops when no level has an actable stack.
 */
export function advanceSchedule(
  schedule: Schedule,
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): { schedule: Schedule; stacks: BattleStack[] } {
  let current = schedule
  let working = [...stacks]
  for (;;) {
    if (levelIsOpen(working, profiles, current.level)) {
      return { schedule: current, stacks: working }
    }
    const nextLevel = findNextLevel(working, profiles, current.level)
    if (nextLevel !== null) {
      current = { round: current.round, level: nextLevel }
      working = openLevel(working, profiles, nextLevel)
      continue
    }
    if (!hasSide(working, 'attacker') || !hasSide(working, 'defender')) {
      return { schedule: current, stacks: working }
    }
    current = { round: current.round + 1, level: maxInitiative }
    // Level 5 opens here directly, so it must clear Defend the same way.
    working = openLevel(
      working.map((stack) => ({
        ...stack,
        hasActed: false,
        hasStruckBack: false,
      })),
      profiles,
      maxInitiative,
    )
  }
}

/** The highest level below `from` with an actable living stack. */
function findNextLevel(
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  from: number,
): number | null {
  for (let level = from - 1; level >= 0; level -= 1) {
    if (actableStacks(stacks, profiles, level).length > 0) return level
  }
  return null
}

function openLevel(
  stacks: readonly BattleStack[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  level: number,
): BattleStack[] {
  return stacks.map((stack) =>
    initiativeOf(stack, profiles) === level
      ? { ...stack, isDefending: false }
      : stack,
  )
}
