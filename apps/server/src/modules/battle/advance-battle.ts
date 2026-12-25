import type { RandomSource } from '../../kernel/index.js'
import type { Battle, BattleRules } from './battle.js'
import { isPassable } from './battlefield.js'
import { hexDistance, sameHex } from './hex-geometry.js'
import {
  findStack,
  finish,
  hit,
  occupiedBy,
  putStack,
  type Profiles,
} from './battle-state.js'
import { pathNextTo } from './movement.js'
import type { BattleStack } from './stack.js'

/**
 * One tick of battle movement: every routed stack takes one step, in the order
 * the routes were accepted (FR-014a). A blocked step ends the route. A melee
 * attack fires when the attacker arrives next to its target; if the target has
 * moved, the attacker follows with the speed it has left.
 */
export function advanceBattle(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
  random: RandomSource,
): Battle {
  let current = battle
  for (const stackId of battle.routeOrder) {
    const stack = findStack(current, stackId)
    if (!stack?.route) continue
    current = stepRoute(current, profiles, rules, random, stack)
  }
  return finish(current, profiles, rules)
}

function stepRoute(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
  random: RandomSource,
  stack: BattleStack,
): Battle {
  const route = stack.route
  if (!route) return battle
  const [next, ...rest] = route.path
  if (next === undefined) return endRoute(battle, stack.id, stack)

  const blocked =
    !isPassable(battle.battlefield, next) ||
    occupiedBy(battle, stack.id).some((hex) => sameHex(hex, next))
  if (blocked) return endRoute(battle, stack.id, stack)

  const moved: BattleStack = {
    ...stack,
    position: next,
    route: { ...route, path: rest, stepsLeft: route.stepsLeft - 1 },
  }
  const after = putStack(battle, stack.id, moved)
  if (rest.length > 0) return after
  return arrive(after, profiles, rules, random, moved)
}

/** The route has used its last planned step: attack, follow, or stop. */
function arrive(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
  random: RandomSource,
  stack: BattleStack,
): Battle {
  const targetId = stack.route?.targetStackId
  if (targetId === undefined) return endRoute(battle, stack.id, stack)
  const target = findStack(battle, targetId)
  if (!target || target.side === stack.side)
    return endRoute(battle, stack.id, stack)

  if (hexDistance(stack.position, target.position) === 1) {
    const attacked = hit(battle, profiles, rules, random, stack.id, targetId, {
      strikeBack: true,
    })
    return endRoute(attacked, stack.id, findStack(attacked, stack.id) ?? stack)
  }

  const budget = stack.route?.stepsLeft ?? 0
  const follow = pathNextTo(
    battle.battlefield,
    occupiedBy(battle, stack.id),
    stack.position,
    target.position,
    budget,
  )
  if (follow === null || follow.length === 0) {
    return endRoute(battle, stack.id, stack)
  }
  return putStack(battle, stack.id, {
    ...stack,
    route: { path: follow, stepsLeft: budget, targetStackId: targetId },
  })
}

/** Clears a finished or stopped route and removes the stack from the order. */
function endRoute(battle: Battle, stackId: string, stack: BattleStack): Battle {
  const cleared = putStack(battle, stackId, { ...stack, route: null })
  return {
    ...cleared,
    routeOrder: cleared.routeOrder.filter((id) => id !== stackId),
  }
}
