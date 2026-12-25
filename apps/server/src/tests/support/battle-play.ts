import type { Coord, PlayerId } from '@heroes/shared'
import {
  executeCommand,
  advanceRoutes,
  type GameState,
  type MatchRules,
  type PrivateMessage,
} from '../../application/match/index.js'
import { combatProfiles } from '../../application/battle/combat-profiles.js'
import {
  actableStacks,
  hexDistance,
  pathNextTo,
  type Battle,
  type BattleStack,
} from '../../modules/battle/index.js'
import { deepFreeze, testRules } from './match-fixture.js'

const MAX_ACTIONS = 5000
/** Long enough to plan a route across any battlefield. */
const BIG_BUDGET = 1000

/**
 * Plays every running battle to its end through the real command path. Each
 * actable stack shoots an enemy in range, attacks an adjacent enemy, or walks
 * towards the nearest enemy and attacks it; a stack with no way to an enemy
 * waits. Returns the final state and every message that the battles produced.
 */
export function playBattles(
  state: GameState,
  rules: MatchRules = testRules,
): { state: GameState; messages: PrivateMessage[] } {
  let current = state
  const messages: PrivateMessage[] = []
  for (let actions = 0; ; actions += 1) {
    if (actions > MAX_ACTIONS) throw new Error('The battle does not end')
    const battle = current.battle
    if (battle === null) break
    const profiles = combatProfiles(rules.balance)
    const actor = actableStacks(battle.stacks, profiles, battle.level)[0]
    if (actor === undefined) {
      const moved = advanceRoutes(current, rules)
      current = deepFreeze(moved.state)
      messages.push(...moved.messages)
      continue
    }
    const playerId = playerOf(battle, actor)
    const command = policy(battle, actor, rules)
    const result = executeCommand(current, playerId, command, rules)
    if (!result.ok) throw new Error(result.violation.message)
    current = deepFreeze(result.value.state)
    messages.push(...result.value.messages)
  }
  return { state: current, messages }
}

function playerOf(battle: Battle, stack: BattleStack): PlayerId {
  return stack.side === 'attacker'
    ? battle.attacker.playerId
    : battle.defender.playerId
}

function policy(battle: Battle, stack: BattleStack, rules: MatchRules) {
  const profile = combatProfiles(rules.balance)[stack.unitTypeId]
  if (!profile) throw new Error(`no profile for ${stack.unitTypeId}`)
  const enemies = battle.stacks.filter((other) => other.side !== stack.side)
  const base = {
    type: 'battle.act' as const,
    battleId: battle.id,
    stackId: stack.id,
  }
  const nearest = [...enemies].sort(
    (a, b) =>
      hexDistance(stack.position, a.position) -
      hexDistance(stack.position, b.position),
  )[0]
  if (nearest === undefined)
    return { ...base, action: { kind: 'wait' as const } }
  const distance = hexDistance(stack.position, nearest.position)

  if (profile.attackType === 'ranged' && distance <= profile.range) {
    return {
      ...base,
      action: { kind: 'shoot' as const, targetStackId: nearest.id },
    }
  }
  if (profile.attackType === 'melee' && distance === 1) {
    return {
      ...base,
      action: {
        kind: 'attack' as const,
        targetStackId: nearest.id,
        path: [] as Coord[],
      },
    }
  }
  const occupied = battle.stacks
    .filter((other) => other.id !== stack.id)
    .map((other) => other.position)
  const route = pathNextTo(
    battle.battlefield,
    occupied,
    stack.position,
    nearest.position,
    BIG_BUDGET,
  )
  if (route === null || route.length === 0) {
    return { ...base, action: { kind: 'wait' as const } }
  }
  const path = route.map(({ q, r }) => ({ x: q, y: r }))
  if (path.length <= profile.speed && profile.attackType === 'melee') {
    return {
      ...base,
      action: { kind: 'attack' as const, targetStackId: nearest.id, path },
    }
  }
  return {
    ...base,
    action: { kind: 'move' as const, path: path.slice(0, profile.speed) },
  }
}
