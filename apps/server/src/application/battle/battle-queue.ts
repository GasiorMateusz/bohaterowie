import type {
  Army,
  BattleDropReason,
  Coord,
  HeroId,
  TownId,
} from '@heroes/shared'
import { countUnits } from '../../modules/heroes/index.js'
import { distance } from '../../modules/world/index.js'
import type {
  BattleTarget,
  GameState,
  MatchRules,
  MatchUpdate,
  PrivateMessage,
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
 * Starts the first waiting attack that is still valid. An attack that is not
 * valid is dropped and its attacker is told why. Does nothing while a battle
 * runs.
 */
export function startNextBattle(
  state: GameState,
  rules: MatchRules,
): MatchUpdate {
  if (state.battle !== null) return { state, messages: [] }
  let current = state
  const messages: PrivateMessage[] = []
  while (current.battleQueue.length > 0) {
    const [entry, ...rest] = current.battleQueue
    if (entry === undefined) break
    current = { ...current, battleQueue: rest }
    const reason = dropReason(current, entry)
    if (reason !== null) {
      messages.push(dropped(entry, reason))
      continue
    }
    const started = startBattle(
      current,
      entry.attackerHeroId,
      entry.target,
      rules,
    )
    if (started.ok) return { state: started.value, messages }
    // A layout that does not fit is the only refusal left after the checks above.
    if (started.violation.code !== 'INTERNAL_ERROR') {
      throw new Error(started.violation.message)
    }
    messages.push(dropped(entry, 'noLayout'))
  }
  return { state: current, messages }
}

/** Why a waiting attack can no longer start, or null when it still can. */
function dropReason(
  state: GameState,
  entry: WaitingBattle,
): BattleDropReason | null {
  const attacker = state.heroes[entry.attackerHeroId]
  if (!attacker || attacker.status !== 'active' || attacker.position === null) {
    return 'attackerGone'
  }
  const target = targetOf(state, entry.target)
  if (target === null || target.position === null) return 'targetGone'
  if (countUnits(target.army) === 0) return 'targetEmpty'
  return distance(attacker.position, target.position) === 1
    ? null
    : 'notAdjacent'
}

function targetOf(
  state: GameState,
  target: BattleTarget,
): { army: Army; position: Coord | null } | null {
  if (target.kind === 'hero') {
    const hero = state.heroes[target.heroId]
    return hero?.status === 'active'
      ? { army: hero.army, position: hero.position }
      : null
  }
  const town = state.towns[target.townId]
  return town ? { army: town.garrison, position: town.position } : null
}

function dropped(
  entry: WaitingBattle,
  reason: BattleDropReason,
): PrivateMessage {
  return {
    playerId: entry.attackerPlayerId,
    message: { type: 'battle.dropped', reason },
  }
}
