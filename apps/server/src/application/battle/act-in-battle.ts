import type { Coord, PlayerId } from '@heroes/shared'
import { createRandom, reject, type Result } from '../../kernel/index.js'
import {
  act,
  type BattleSide,
  type HexCoord,
  type StackAction,
} from '../../modules/battle/index.js'
import type {
  GameState,
  MatchRules,
  MatchUpdate,
} from '../match/consequences.js'
import { combatProfiles } from './combat-profiles.js'
import { settleBattle } from './settle-battle.js'
import { startNextBattle } from './battle-queue.js'

export interface BattleCommandInput {
  battleId: string
  stackId: string
  action:
    | { kind: 'move'; path: Coord[] }
    | { kind: 'attack'; targetStackId: string; path: Coord[] }
    | { kind: 'shoot'; targetStackId: string }
    | { kind: 'wait' }
    | { kind: 'defend' }
    | { kind: 'retreat' }
}

/** Every refusal of an unknown battle, stack, or foreign stack reads the same. */
const NOT_YOURS = 'No such stack in your battle'

/**
 * Applies one battle command of `playerId`. When the battle ends, it is
 * settled and the next waiting attack starts. A refusal changes nothing.
 */
export function actInBattle(
  state: GameState,
  playerId: PlayerId,
  input: BattleCommandInput,
  rules: MatchRules,
): Result<MatchUpdate> {
  const battle = state.battle
  if (!battle || battle.id !== input.battleId) {
    return reject('ILLEGAL_ACTION', NOT_YOURS)
  }
  const side = sideOf(battle, playerId)
  const stack = battle.stacks.find(
    (candidate) => candidate.id === input.stackId,
  )
  if (!side || !stack || stack.side !== side) {
    return reject('ILLEGAL_ACTION', NOT_YOURS)
  }

  const random = createRandom(parseState(battle.rngState))
  const result = act(
    battle,
    combatProfiles(rules.balance),
    rules.balance.battle,
    side,
    { stackId: input.stackId, action: toDomainAction(input.action) },
    random,
  )
  if (!result.ok) return result

  const updated = { ...result.value, rngState: random.state() }
  const withBattle: GameState = { ...state, battle: updated }
  if (updated.status === 'active') {
    return { ok: true, value: { state: withBattle, messages: [] } }
  }
  const settled = settleBattle(withBattle, rules)
  const next = startNextBattle(settled.state, rules)
  return {
    ok: true,
    value: {
      state: next.state,
      messages: [...settled.messages, ...next.messages],
    },
  }
}

function sideOf(
  battle: { attacker: { playerId: string }; defender: { playerId: string } },
  playerId: PlayerId,
): BattleSide | undefined {
  if (battle.attacker.playerId === playerId) return 'attacker'
  if (battle.defender.playerId === playerId) return 'defender'
  return undefined
}

function parseState(rngState: string): number {
  const seed = Number.parseInt(rngState, 16)
  if (!Number.isInteger(seed))
    throw new Error('The battle has no valid random state')
  return seed
}

/** Wire coordinates are axial: x is q and y is r. */
function toHex(coord: Coord): HexCoord {
  return { q: coord.x, r: coord.y }
}

function toDomainAction(action: BattleCommandInput['action']): StackAction {
  switch (action.kind) {
    case 'move':
      return { kind: 'move', path: action.path.map(toHex) }
    case 'attack':
      return {
        kind: 'attack',
        targetStackId: action.targetStackId,
        path: action.path.map(toHex),
      }
    case 'shoot':
      return { kind: 'shoot', targetStackId: action.targetStackId }
    case 'wait':
      return { kind: 'wait' }
    case 'defend':
      return { kind: 'defend' }
    case 'retreat':
      return { kind: 'retreat' }
  }
}
