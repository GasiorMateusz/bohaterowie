import type {
  Army,
  CombatResolvedMessage,
  Coord,
  PlayerId,
} from '@heroes/shared'
import {
  armyStrength,
  resolveCombat,
  type CombatSideResult,
} from '../../modules/combat/index.js'
import {
  experienceFor,
  shareExperience,
  unitLevel,
} from '../../modules/heroes/index.js'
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
  /**
   * The level points that the hero has assigned, plus the damage and defense
   * changes of worn artifacts. Null without a hero: a garrison and neutral
   * units earn no hero experience and get no bonus.
   */
  assignedPoints: number | null
}

export interface FightResult {
  winner: 'attacker' | 'defender' | 'draw'
  /** The surviving units. */
  attacker: Army
  defender: Army
  /** What the heroes earn from: the hit points lost and each side's share. */
  hitPointsLost: number
  percent: { attacker: number; defender: number }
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
  const { units: unitTypes, combat, heroes, unitExperience } = rules.balance
  const unitStrength = Object.fromEntries(
    Object.entries(unitTypes).map(([id, { strength }]) => [id, strength]),
  )
  // Both sides are scaled from 100, so the loss ratio stays exact.
  const scaleOf = ({ assignedPoints }: Contender) =>
    // Lowered values can cancel the strength, but never turn it negative.
    Math.max(0, 100 + heroes.formulaBonusPercent * (assignedPoints ?? 0))
  const result = resolveCombat(
    attacker.army,
    defender.army,
    { ...combat, unitStrength },
    { attacker: scaleOf(attacker), defender: scaleOf(defender) },
    (stack) =>
      100 +
      unitExperience.formulaStrengthPercent *
        unitLevel(stack, unitExperience.levels),
  )
  // Only neutral units and camp guards belong to no player.
  const guardBonus =
    defender.playerId === null && result.winner === 'attacker'
      ? heroes.guardHealthPerStrength *
        armyStrength(defender.army, unitStrength)
      : 0
  const hitPointsLost = [
    ...result.attacker.losses,
    ...result.defender.losses,
  ].reduce((total, { unitTypeId, count }) => {
    const unit = unitTypes[unitTypeId]
    if (!unit) throw new Error(`Unknown unit type "${unitTypeId}" in a fight`)
    return total + count * unit.battle.health
  }, guardBonus)
  const percentFor = (side: 'attacker' | 'defender') => {
    if (result.winner === 'draw') return heroes.drawPercent
    return result.winner === side ? heroes.winPercent : 0
  }
  const percent = {
    attacker: percentFor('attacker'),
    defender: percentFor('defender'),
  }
  const experienceOf = (contender: Contender): number | undefined => {
    if (contender.assignedPoints === null) return undefined
    const side = contender === attacker ? 'attacker' : 'defender'
    return experienceFor(hitPointsLost, percent[side])
  }
  // Neutral units and camp guards earn nothing; a garrison earns for its units.
  const trained = (side: 'attacker' | 'defender') => {
    const contender = side === 'attacker' ? attacker : defender
    const { army } = result[side]
    return contender.playerId === null
      ? { army, given: 0 }
      : shareExperience(
          contender.army,
          army,
          experienceFor(hitPointsLost, percent[side]),
        )
  }
  const units = { attacker: trained('attacker'), defender: trained('defender') }
  const winner = { attacker, defender, draw: null }[result.winner]
  const combatId = rules.createId()

  const report = (
    own: Contender,
    enemy: Contender,
    ownResult: CombatSideResult,
    enemyResult: CombatSideResult,
  ): PrivateMessage[] => {
    if (own.playerId === null) return []
    const isEnemyVisible = visibleTo(state, own.playerId, rules).has(
      coordKey(enemy.position),
    )
    const ownExperience = experienceOf(own)
    const enemyExperience = experienceOf(enemy)
    const side = own === attacker ? 'attacker' : 'defender'
    const { army, given } = units[side]
    const message: CombatResolvedMessage = {
      type: 'combat.resolved',
      combatId,
      outcome: winner === null ? 'draw' : winner === own ? 'win' : 'loss',
      winnerId: winner?.playerId ?? null,
      ownLosses: orderStacks(ownResult.losses, rules),
      ...(isEnemyVisible
        ? { enemyLosses: orderStacks(enemyResult.losses, rules) }
        : {}),
      ...(ownExperience === undefined ? {} : { ownExperience }),
      ...(army.stacks.length === 0 ? {} : { ownUnitExperience: given }),
      ...(isEnemyVisible && enemyExperience !== undefined
        ? { enemyExperience }
        : {}),
      continuation: 'stopped',
    }
    return [{ playerId: own.playerId, message }]
  }

  return {
    winner: result.winner,
    attacker: units.attacker.army,
    defender: units.defender.army,
    hitPointsLost,
    percent,
    messages: [
      ...report(attacker, defender, result.attacker, result.defender),
      ...report(defender, attacker, result.defender, result.attacker),
    ],
  }
}
