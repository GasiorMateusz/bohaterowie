import {
  accept,
  reject,
  type Result,
  type RandomSource,
} from '../../kernel/index.js'
import type { Battle, BattleRules, BattleSide } from './battle.js'
import { isValidPath } from './movement.js'
import { hexDistance, type HexCoord } from './hex-geometry.js'
import {
  findStack,
  finish,
  hit,
  occupiedBy,
  profileFor,
  putStack,
  type Profiles,
} from './battle-state.js'
import { initiativeOf } from './initiative.js'
import { logEvent } from './battle-log.js'
import type { BattleStack } from './stack.js'

/** A command for one stack, with domain coordinates (x and y are q and r). */
export type StackAction =
  | { kind: 'move'; path: HexCoord[] }
  | { kind: 'attack'; targetStackId: string; path: HexCoord[] }
  | { kind: 'shoot'; targetStackId: string }
  | { kind: 'wait' }
  | { kind: 'defend' }
  | { kind: 'retreat' }

export interface StackCommand {
  stackId: string
  action: StackAction
}

type Outcome = Result<Battle>

/**
 * Accepts one activation of a stack of `side`. A rejection returns a violation
 * and nothing changes. Movement runs step by step in `advanceBattle`; here a
 * route is only planned, and a melee attack without a path resolves at once.
 */
export function act(
  battle: Battle,
  profiles: Profiles,
  rules: BattleRules,
  side: BattleSide,
  command: StackCommand,
  random: RandomSource,
): Outcome {
  if (battle.status !== 'active') {
    return reject('INVALID_PHASE', 'The battle is over')
  }
  const stack = findStack(battle, command.stackId)
  if (!stack || stack.side !== side) {
    return reject('ILLEGAL_ACTION', 'That stack is not yours')
  }
  if (stack.hasActed) {
    return reject('ILLEGAL_ACTION', 'That stack has already acted this round')
  }
  if (initiativeOf(stack, profiles) !== battle.level) {
    return reject(
      'ILLEGAL_ACTION',
      'That stack cannot act at this initiative level',
    )
  }
  const profile = profileFor(profiles, stack.unitTypeId)
  const occupied = occupiedBy(battle, stack.id)
  const action = command.action

  switch (action.kind) {
    case 'retreat':
      // A garrison has no hero to take away, so only the attacker or a defending hero may retreat.
      if (side === 'defender' && battle.defender.kind === 'town') {
        return reject('ILLEGAL_ACTION', 'A town garrison cannot retreat')
      }
      if (battle.retreatBlocked.includes(side)) {
        return reject('ILLEGAL_ACTION', 'A hero in a town cannot retreat')
      }
      return accept(
        logEvent(retreat(setActed(battle, stack), side), {
          kind: 'retreat',
          side,
        }),
      )
    case 'wait':
      return accept(
        finish(
          logEvent(setActed(battle, stack), {
            kind: 'action',
            side,
            unitTypeId: stack.unitTypeId,
            action: 'wait',
          }),
          profiles,
          rules,
        ),
      )
    case 'defend':
      return accept(
        finish(
          logEvent(
            putStack(battle, stack.id, {
              ...stack,
              hasActed: true,
              isDefending: true,
            }),
            {
              kind: 'action',
              side,
              unitTypeId: stack.unitTypeId,
              action: 'defend',
            },
          ),
          profiles,
          rules,
        ),
      )
    case 'move': {
      if (action.path.length === 0) {
        return reject('INVALID_PATH', 'A move needs at least one step')
      }
      if (
        !isValidPath(
          battle.battlefield,
          occupied,
          stack.position,
          action.path,
          profile.speed + stack.speedBonus,
        )
      ) {
        return reject('INVALID_PATH', 'The path is blocked or too long')
      }
      return accept(
        planRoute(
          battle,
          stack,
          action.path,
          profile.speed + stack.speedBonus,
          undefined,
        ),
      )
    }
    case 'attack': {
      if (profile.attackType !== 'melee') {
        return reject(
          'ILLEGAL_ACTION',
          'Only melee stacks attack in melee; shoot instead',
        )
      }
      const target = enemyOf(battle, stack, action.targetStackId)
      if (!target)
        return reject(
          'ILLEGAL_ACTION',
          'That target is not an enemy in the battle',
        )
      if (
        !isValidPath(
          battle.battlefield,
          occupied,
          stack.position,
          action.path,
          profile.speed + stack.speedBonus,
        )
      ) {
        return reject('INVALID_PATH', 'The path is blocked or too long')
      }
      const end = action.path.at(-1) ?? stack.position
      if (hexDistance(end, target.position) !== 1) {
        return reject(
          'ILLEGAL_ACTION',
          'The attack must end next to its target',
        )
      }
      if (action.path.length === 0) {
        const attacked = hit(
          setActed(battle, stack),
          profiles,
          rules,
          random,
          stack.id,
          target.id,
          {
            strikeBack: true,
          },
        )
        return accept(finish(attacked, profiles, rules))
      }
      return accept(
        planRoute(
          battle,
          stack,
          action.path,
          profile.speed + stack.speedBonus,
          target.id,
        ),
      )
    }
    case 'shoot': {
      if (profile.attackType !== 'ranged') {
        return reject('ILLEGAL_ACTION', 'Only ranged stacks shoot')
      }
      const target = enemyOf(battle, stack, action.targetStackId)
      if (!target)
        return reject(
          'ILLEGAL_ACTION',
          'That target is not an enemy in the battle',
        )
      if (hexDistance(stack.position, target.position) > profile.range) {
        return reject('ILLEGAL_ACTION', 'The target is out of range')
      }
      const shot = hit(
        setActed(battle, stack),
        profiles,
        rules,
        random,
        stack.id,
        target.id,
        {
          strikeBack: false,
        },
      )
      return accept(finish(shot, profiles, rules))
    }
  }
}

/** The side that retreats loses the battle at once; the other side wins. */
function retreat(battle: Battle, side: BattleSide): Battle {
  return {
    ...battle,
    status: 'won',
    result: {
      winner: side === 'attacker' ? 'defender' : 'attacker',
      reason: 'retreat',
    },
    routeOrder: [],
  }
}

function setActed(battle: Battle, stack: BattleStack): Battle {
  return putStack(battle, stack.id, { ...stack, hasActed: true })
}

function planRoute(
  battle: Battle,
  stack: BattleStack,
  path: HexCoord[],
  speed: number,
  targetStackId: string | undefined,
): Battle {
  const route = {
    path: [...path],
    stepsLeft: speed,
    ...(targetStackId === undefined ? {} : { targetStackId }),
  }
  const planned = putStack(battle, stack.id, {
    ...stack,
    hasActed: true,
    route,
  })
  return {
    ...planned,
    routeOrder: [...planned.routeOrder, stack.id],
  }
}

function enemyOf(
  battle: Battle,
  stack: BattleStack,
  targetId: string,
): BattleStack | undefined {
  return battle.stacks.find(
    (other) => other.id === targetId && other.side !== stack.side,
  )
}
