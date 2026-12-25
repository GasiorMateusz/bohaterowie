import type {
  Army,
  BattleEndedMessage,
  HeroId,
  UnitStack,
} from '@heroes/shared'
import {
  type Battle,
  type BattleDefender,
  type BattleSide,
} from '../../modules/battle/index.js'
import {
  awardExperience,
  experienceFor,
  toArmy,
} from '../../modules/heroes/index.js'
import { objectAt } from '../../modules/world/index.js'
import { enterTile } from '../match/consequences.js'
import {
  endMatch,
  loseHero,
  requireHero,
  requireTown,
  updateHero,
  updateTown,
  type GameState,
  type MatchRules,
  type MatchUpdate,
  type PrivateMessage,
  type WaitingBattle,
} from '../match/consequences.js'
import { queueBattleFirst } from './battle-queue.js'
import { combatProfiles } from './combat-profiles.js'

/**
 * Settles a finished battle (data-model.md "Settlement result"). Survivors go
 * back to their hero or garrison, wounded ones healed. A wiped hero is removed.
 * The winning attacker takes the tile; a town falls to the attacker that beats
 * its garrison. A hero that wins on a town tile starts the garrison fight next.
 */
export function settleBattle(state: GameState, rules: MatchRules): MatchUpdate {
  const battle = state.battle
  if (!battle?.result) throw new Error('Only a finished battle can be settled')

  const attackerHeroId = battle.attacker.heroId
  const attackerBefore = requireHero(state, attackerHeroId).army
  const defenderBefore = defenderArmy(state, battle.defender)
  const attackerLeft = survivors(battle, 'attacker')
  const defenderLeft = survivors(battle, 'defender')

  const lost = hitPointsLost(battle, [attackerBefore, defenderBefore], rules)
  const { winner } = battle.result
  const percentFor = (side: BattleSide) => {
    const { drawPercent, winPercent } = rules.balance.heroes
    if (winner === null) return drawPercent
    return winner === side ? winPercent : 0
  }
  const experience = {
    attacker: experienceFor(lost, percentFor('attacker')),
    defender:
      battle.defender.kind === 'hero'
        ? experienceFor(lost, percentFor('defender'))
        : undefined,
  }

  let next: GameState = { ...state, battle: null }
  next = keepSide(next, attackerHeroId, attackerLeft)
  next = keepDefender(next, battle.defender, defenderLeft)
  next = reward(next, attackerHeroId, lost, percentFor('attacker'))
  if (battle.defender.kind === 'hero') {
    next = reward(next, battle.defender.heroId, lost, percentFor('defender'))
  }

  if (battle.result.winner === 'attacker') {
    next = conquer(next, state, battle.defender, attackerHeroId, rules)
  }

  return {
    state: next,
    messages: [
      message(
        battle,
        'attacker',
        attackerBefore,
        attackerLeft,
        defenderBefore,
        defenderLeft,
        experience,
      ),
      message(
        battle,
        'defender',
        defenderBefore,
        defenderLeft,
        attackerBefore,
        attackerLeft,
        experience,
      ),
    ],
  }
}

/**
 * The health of all units before the battle minus what the stacks still have.
 * Partial damage counts; overkill and a retreating side's survivors do not.
 */
function hitPointsLost(
  battle: Battle,
  armiesBefore: Army[],
  rules: MatchRules,
): number {
  const profiles = combatProfiles(rules.balance)
  const before = armiesBefore
    .flatMap(({ stacks }) => stacks)
    .reduce((total, { unitTypeId, count }) => {
      const profile = profiles[unitTypeId]
      if (!profile) throw new Error(`Unknown unit type "${unitTypeId}"`)
      return total + count * profile.unitHealth
    }, 0)
  return battle.stacks.reduce((left, { health }) => left - health, before)
}

/** Only a hero that survived the battle has somewhere to keep experience. */
function reward(
  state: GameState,
  heroId: HeroId,
  lost: number,
  percent: number,
): GameState {
  const hero = requireHero(state, heroId)
  return hero.status === 'active'
    ? updateHero(state, awardExperience(hero, lost, percent))
    : state
}

/** A retreat leaves the retreating side with no units. */
function retreatingSide(battle: Battle): BattleSide | null {
  const result = battle.result
  if (result?.reason !== 'retreat' || result.winner === null) return null
  return result.winner === 'attacker' ? 'defender' : 'attacker'
}

function survivors(battle: Battle, side: BattleSide): Army {
  if (retreatingSide(battle) === side) return toArmy([])
  return toArmy(
    battle.stacks
      .filter((stack) => stack.side === side && stack.count > 0)
      .map((stack) => [stack.unitTypeId, stack.count]),
  )
}

function defenderArmy(state: GameState, defender: BattleDefender): Army {
  return defender.kind === 'hero'
    ? requireHero(state, defender.heroId).army
    : requireTown(state, defender.townId).garrison
}

function keepSide(state: GameState, heroId: HeroId, army: Army): GameState {
  const hero = requireHero(state, heroId)
  return army.stacks.length === 0
    ? loseHero(state, hero)
    : updateHero(state, { ...hero, army, activePath: null })
}

function keepDefender(
  state: GameState,
  defender: BattleDefender,
  army: Army,
): GameState {
  if (defender.kind === 'hero') return keepSide(state, defender.heroId, army)
  const town = requireTown(state, defender.townId)
  return updateTown(state, { ...town, garrison: army })
}

/**
 * The attacker won. A hero on a town tile leads to the garrison fight, unless
 * the garrison is empty, which captures the town. Otherwise the attacker takes
 * the tile; a town target is captured.
 */
function conquer(
  next: GameState,
  before: GameState,
  defender: BattleDefender,
  attackerHeroId: HeroId,
  rules: MatchRules,
): GameState {
  const attacker = requireHero(next, attackerHeroId)
  if (defender.kind === 'town') {
    return capture(
      next,
      attacker,
      requireTown(before, defender.townId).position,
      rules,
    )
  }
  const tile = requireHero(before, defender.heroId).position
  if (tile === null) throw new Error('A defending hero must stand on the board')
  const onTown = objectAt(before.world, tile)?.value
  if (
    onTown?.kind === 'town' &&
    requireTown(next, onTown.townId).garrison.stacks.length > 0
  ) {
    const waiting: WaitingBattle = {
      id: rules.createId(),
      attackerPlayerId: attacker.ownerId,
      attackerHeroId,
      target: { kind: 'town', townId: onTown.townId },
    }
    return queueBattleFirst(next, waiting)
  }
  if (onTown?.kind === 'town') {
    return capture(next, attacker, tile, rules)
  }
  return enterTile(next, attacker, tile, rules)
}

function capture(
  state: GameState,
  attacker: { ownerId: string; id: HeroId },
  tile: { x: number; y: number },
  rules: MatchRules,
): GameState {
  const entered = enterTile(state, requireHero(state, attacker.id), tile, rules)
  return endMatch(entered, { winnerId: attacker.ownerId, reason: 'town' })
}

function message(
  battle: Battle,
  side: BattleSide,
  ownBefore: Army,
  ownLeft: Army,
  enemyBefore: Army,
  enemyLeft: Army,
  experience: Record<BattleSide, number | undefined>,
): PrivateMessage {
  const playerId =
    side === 'attacker' ? battle.attacker.playerId : battle.defender.playerId
  const body: BattleEndedMessage = {
    type: 'battle.ended',
    battleId: battle.id,
    winner: battle.result?.winner ?? null,
    reason: battle.result?.reason ?? 'annihilation',
    ownLosses: losses(ownBefore, ownLeft),
    enemyLosses: losses(enemyBefore, enemyLeft),
  }
  const own = experience[side]
  const enemy = experience[side === 'attacker' ? 'defender' : 'attacker']
  if (own !== undefined) body.ownExperience = own
  if (enemy !== undefined) body.enemyExperience = enemy
  return { playerId, message: body }
}

/** Units lost between two armies, by type, for types that lost any. */
function losses(before: Army, after: Army): UnitStack[] {
  // Sorted by unit type, so that the report does not depend on army order.
  return before.stacks
    .flatMap(({ unitTypeId, count }) => {
      const left =
        after.stacks.find((stack) => stack.unitTypeId === unitTypeId)?.count ??
        0
      return count > left ? [{ unitTypeId, count: count - left }] : []
    })
    .sort((a, b) =>
      a.unitTypeId < b.unitTypeId ? -1 : a.unitTypeId > b.unitTypeId ? 1 : 0,
    )
}
