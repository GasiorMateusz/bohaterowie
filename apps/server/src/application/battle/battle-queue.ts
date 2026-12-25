import type { HeroId, TownId } from '@heroes/shared'
import { distance } from '../../modules/world/index.js'
import type {
  GameState,
  MatchRules,
  WaitingBattle,
} from '../match/consequences.js'
import { startBattle } from './start-battle.js'

/** Heroes that take part in the running battle or wait for it. */
export function lockedHeroIds(state: GameState): ReadonlySet<HeroId> {
  const ids = new Set<HeroId>()
  if (state.battle) {
    ids.add(state.battle.attacker.heroId)
    if (state.battle.defender.kind === 'hero') {
      ids.add(state.battle.defender.heroId)
    }
  }
  for (const waiting of state.battleQueue) {
    ids.add(waiting.attackerHeroId)
    if (waiting.target.kind === 'hero') ids.add(waiting.target.heroId)
  }
  return ids
}

/** Towns whose garrison fights in the running battle or waits for it. */
export function lockedTownIds(state: GameState): ReadonlySet<TownId> {
  const ids = new Set<TownId>()
  if (state.battle?.defender.kind === 'town') {
    ids.add(state.battle.defender.townId)
  }
  for (const waiting of state.battleQueue) {
    if (waiting.target.kind === 'town') ids.add(waiting.target.townId)
  }
  return ids
}

export function isBattleBusy(state: GameState): boolean {
  return state.battle !== null || state.battleQueue.length > 0
}

export function queueBattle(state: GameState, entry: WaitingBattle): GameState {
  return { ...state, battleQueue: [...state.battleQueue, entry] }
}

/** Puts an attack at the front of the queue, ahead of waiting attacks. */
export function queueBattleFirst(
  state: GameState,
  entry: WaitingBattle,
): GameState {
  return { ...state, battleQueue: [entry, ...state.battleQueue] }
}

/**
 * Starts the first waiting attack that is still valid: the attacker and target
 * are on the board, still adjacent, and the target still has units. Invalid
 * entries are dropped. Does nothing while a battle runs.
 */
export function startNextBattle(
  state: GameState,
  rules: MatchRules,
): GameState {
  if (state.battle !== null) return state
  let current = state
  while (current.battleQueue.length > 0) {
    const [entry, ...rest] = current.battleQueue
    if (entry === undefined) break
    current = { ...current, battleQueue: rest }
    if (!isStillValid(current, entry)) continue
    const started = startBattle(
      current,
      entry.attackerHeroId,
      entry.target,
      rules,
    )
    if (started.ok) return started.value
  }
  return current
}

function isStillValid(state: GameState, entry: WaitingBattle): boolean {
  const attacker = state.heroes[entry.attackerHeroId]
  if (!attacker || attacker.status !== 'active' || attacker.position === null) {
    return false
  }
  const targetPosition =
    entry.target.kind === 'hero'
      ? (state.heroes[entry.target.heroId]?.position ?? null)
      : (state.towns[entry.target.townId]?.position ?? null)
  if (targetPosition === null) return false
  return distance(attacker.position, targetPosition) === 1
}
