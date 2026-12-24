import type {
  Army,
  CombatResolvedMessage,
  Coord,
  PlayerId,
} from '@heroes/shared'
import {
  resolveCombat,
  type CombatSideResult,
} from '../../modules/combat/index.js'
import { coordKey } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules, PrivateMessage } from './match-types.js'
import { orderStacks } from './unit-order.js'
import { visibleTo } from './vision.js'

export interface Contender {
  /** Null for neutral units. */
  playerId: PlayerId | null
  position: Coord
  army: Army
}

export interface FightResult {
  winner: 'attacker' | 'defender' | 'draw'
  /** The surviving units. */
  attacker: Army
  defender: Army
  messages: PrivateMessage[]
}

/**
 * Resolves one fight and reports it to the players who take part in it. The
 * state is the one before the fight: it decides what the players can see.
 */
export function fight(
  state: GameState,
  attacker: Contender,
  defender: Contender,
  rules: MatchRules,
): FightResult {
  const { units, combat } = rules.balance
  const result = resolveCombat(attacker.army, defender.army, {
    ...combat,
    unitStrength: Object.fromEntries(
      Object.entries(units).map(([id, { strength }]) => [id, strength]),
    ),
  })
  const winner = { attacker, defender, draw: null }[result.winner]
  const combatId = rules.createId()

  const report = (
    own: Contender,
    enemy: Contender,
    ownResult: CombatSideResult,
    enemyResult: CombatSideResult,
  ): PrivateMessage[] => {
    if (own.playerId === null) return []
    const visible = visibleTo(state, own.playerId, rules)
    const message: CombatResolvedMessage = {
      type: 'combat.resolved',
      combatId,
      outcome: winner === null ? 'draw' : winner === own ? 'win' : 'loss',
      winnerId: winner?.playerId ?? null,
      ownLosses: orderStacks(ownResult.losses, rules),
      ...(visible.has(coordKey(enemy.position))
        ? { enemyLosses: orderStacks(enemyResult.losses, rules) }
        : {}),
      continuation: 'stopped',
    }
    return [{ playerId: own.playerId, message }]
  }

  return {
    winner: result.winner,
    attacker: result.attacker.army,
    defender: result.defender.army,
    messages: [
      ...report(attacker, defender, result.attacker, result.defender),
      ...report(defender, attacker, result.defender, result.attacker),
    ],
  }
}
