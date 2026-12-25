import { createRandom } from '../../kernel/index.js'
import { advanceBattle, type Battle } from '../../modules/battle/index.js'
import type {
  GameState,
  MatchRules,
  MatchUpdate,
} from '../match/consequences.js'
import { combatProfiles } from './combat-profiles.js'
import { startNextBattle } from './battle-queue.js'
import { settleBattle } from './settle-battle.js'

/**
 * One movement tick of the running battle. A finished battle is settled and
 * the next waiting attack starts. Returns the same state when no battle runs.
 */
export function tickBattle(state: GameState, rules: MatchRules): MatchUpdate {
  const battle = state.battle
  if (battle === null || battle.status !== 'active') {
    return { state, messages: [] }
  }
  const random = createRandom(parseRng(battle))
  const advanced = advanceBattle(
    battle,
    combatProfiles(rules.balance),
    rules.balance.battle,
    random,
  )
  const updated: Battle = { ...advanced, rngState: random.state() }
  const withBattle: GameState = { ...state, battle: updated }
  if (updated.status === 'active') return { state: withBattle, messages: [] }
  const settled = settleBattle(withBattle, rules)
  const next = startNextBattle(settled.state, rules)
  return {
    state: next.state,
    messages: [...settled.messages, ...next.messages],
  }
}

function parseRng(battle: Battle): number {
  const seed = Number.parseInt(battle.rngState, 16)
  if (!Number.isInteger(seed))
    throw new Error('The battle has no valid random state')
  return seed
}
