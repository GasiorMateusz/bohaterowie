import type {
  Coord,
  Hero,
  HeroId,
  MapObject,
  ObjectId,
  TownId,
} from '@heroes/shared'
import { gain } from '../../modules/economy/index.js'
import {
  addUnits,
  awardExperience,
  countUnits,
} from '../../modules/heroes/index.js'
import {
  coordKey,
  movementCostAt,
  objectAt,
  removeObject,
  replaceObject,
} from '../../modules/world/index.js'
import { isBattleBusy, queueBattle, startBattle } from '../battle/index.js'
import { endMatch } from './end-match.js'
import { enterTile } from './enter-tile.js'
import { artifactModifiers } from './equipment.js'
import { fight, type Contender, type FightResult } from './fight.js'
import type { BattleTarget, GameState } from './game-state.js'
import { loseHero } from './lose-hero.js'
import type { MatchRules, MatchUpdate } from './match-types.js'
import {
  heroPositions,
  requireHero,
  requirePlayer,
  requireTown,
  updateHero,
  updatePlayer,
  updateTown,
} from './state-access.js'

type Guarded = Extract<MapObject, { kind: 'camp' | 'neutral' }>

interface Stage extends MatchUpdate {
  /** Whether the attacker may go on to the next stage or enter the tile. */
  isWon: boolean
}

/**
 * The step of a hero onto a tile that an enemy holds. A hero on the tile fights
 * first, and then whatever guards the tile itself. The step always costs the
 * movement cost of the tile and ends the route; only a hero that wins every
 * fight enters.
 */
export function attack(
  state: GameState,
  hero: Hero,
  target: Coord,
  rules: MatchRules,
): MatchUpdate {
  const defenderId = heroPositions(state).get(coordKey(target))
  const object = objectAt(state.world, target)
  const paid = updateHero(state, {
    ...hero,
    movementRemaining:
      hero.movementRemaining - movementCostAt(state.world, target),
    activePath: null,
  })
  const battleTarget = playerBattleTarget(state, hero, defenderId, object)
  if (battleTarget !== null) {
    return {
      state: fightInBattle(paid, hero, battleTarget, rules),
      messages: [],
    }
  }

  const duel =
    defenderId === undefined
      ? unopposed(paid)
      : attackHero(paid, hero.id, defenderId, rules)
  const siege =
    duel.isWon && object !== null
      ? attackObject(duel.state, hero.id, target, object, rules)
      : { ...duel, messages: [] }
  const messages = [...duel.messages, ...siege.messages]
  if (!siege.isWon) return { state: siege.state, messages }

  const winner = requireHero(siege.state, hero.id)
  const entered = enterTile(siege.state, winner, target, rules)
  const isCapture = object !== null && isEnemyTown(state, hero, object.value)
  return {
    state: isCapture
      ? endMatch(entered, { winnerId: hero.ownerId, reason: 'town' })
      : entered,
    messages,
  }
}

/**
 * A fight between players that has units on both sides becomes a battle. A
 * camp, a neutral group, or an army without units stays automatic.
 */
function playerBattleTarget(
  state: GameState,
  attacker: Hero,
  defenderId: HeroId | undefined,
  object: { value: MapObject } | null,
): BattleTarget | null {
  if (countUnits(attacker.army) === 0) return null
  if (defenderId !== undefined) {
    const defender = requireHero(state, defenderId)
    return countUnits(defender.army) > 0
      ? { kind: 'hero', heroId: defenderId }
      : null
  }
  if (object === null || !isEnemyTown(state, attacker, object.value))
    return null
  if (object.value.kind !== 'town') return null
  const town = requireTown(state, object.value.townId)
  return countUnits(town.garrison) > 0
    ? { kind: 'town', townId: town.id }
    : null
}

/** Starts the battle now, or queues it behind the running one. */
function fightInBattle(
  state: GameState,
  attacker: Hero,
  target: BattleTarget,
  rules: MatchRules,
): GameState {
  if (!isBattleBusy(state)) {
    const started = startBattle(state, attacker.id, target, rules)
    if (!started.ok) throw new Error(started.violation.message)
    return started.value
  }
  return queueBattle(state, {
    id: rules.createId(),
    attackerPlayerId: attacker.ownerId,
    attackerHeroId: attacker.id,
    target,
  })
}

/** Whether entering the tile of this object needs an attack. */
export function isHostile(
  state: GameState,
  hero: Hero,
  object: MapObject,
): boolean {
  return (
    object.kind === 'camp' ||
    object.kind === 'neutral' ||
    isEnemyTown(state, hero, object)
  )
}

function isEnemyTown(state: GameState, hero: Hero, object: MapObject): boolean {
  return (
    object.kind === 'town' &&
    requireTown(state, object.townId).ownerId !== hero.ownerId
  )
}

function unopposed(state: GameState): Stage {
  return { state, messages: [], isWon: true }
}

function attackHero(
  state: GameState,
  attackerId: HeroId,
  defenderId: HeroId,
  rules: MatchRules,
): Stage {
  const attacker = requireHero(state, attackerId)
  const defender = requireHero(state, defenderId)
  const result = fight(
    state,
    contender(state, attacker, rules),
    contender(state, defender, rules),
    rules,
  )
  const defended =
    result.winner === 'attacker'
      ? loseHero(state, defender)
      : updateHero(
          state,
          awardExperience(
            { ...defender, army: result.defender, activePath: null },
            result.hitPointsLost,
            result.percent.defender,
            rules.balance.heroes,
          ),
        )
  return settleAttacker(defended, attacker, result, rules)
}

function attackObject(
  state: GameState,
  attackerId: HeroId,
  target: Coord,
  { id, value }: { id: ObjectId; value: MapObject },
  rules: MatchRules,
): Stage {
  const attacker = requireHero(state, attackerId)
  switch (value.kind) {
    case 'camp':
    case 'neutral':
      return attackGuard(state, attacker, target, id, value, rules)
    case 'town':
      return isEnemyTown(state, attacker, value)
        ? attackGarrison(state, attacker, value.townId, rules)
        : unopposed(state)
    case 'resource':
    case 'item':
      return unopposed(state)
  }
}

function attackGuard(
  state: GameState,
  attacker: Hero,
  position: Coord,
  objectId: ObjectId,
  object: Guarded,
  rules: MatchRules,
): Stage {
  const army = object.kind === 'camp' ? object.guard : object.army
  const result = fight(
    state,
    contender(state, attacker, rules),
    { playerId: null, position, army, assignedPoints: null },
    rules,
  )
  if (result.winner !== 'attacker') {
    // A guard without units stays, until a hero with units clears it.
    const guard = result.defender
    const weakened: Guarded =
      object.kind === 'camp' ? { ...object, guard } : { ...object, army: guard }
    const world = replaceObject(state.world, objectId, weakened)
    return settleAttacker({ ...state, world }, attacker, result, rules)
  }
  // A camp's artifact takes its place, so that entering the tile collects it
  // or leaves it there.
  const world =
    object.kind === 'camp' && object.artifactId !== undefined
      ? replaceObject(state.world, objectId, {
          kind: 'item',
          itemId: object.artifactId,
        })
      : removeObject(state.world, objectId)
  const cleared = settleAttacker({ ...state, world }, attacker, result, rules)
  return { ...cleared, state: reward(cleared.state, attacker.id, object) }
}

function reward(state: GameState, heroId: HeroId, object: Guarded): GameState {
  const hero = requireHero(state, heroId)
  if (object.kind === 'camp') {
    const army = addUnits(hero.army, object.reward.stacks)
    return updateHero(state, { ...hero, army })
  }
  const player = requirePlayer(state, hero.ownerId)
  const resources = gain(player.resources, object.reward)
  return updatePlayer(state, { ...player, resources })
}

function attackGarrison(
  state: GameState,
  attacker: Hero,
  townId: TownId,
  rules: MatchRules,
): Stage {
  const town = requireTown(state, townId)
  const { ownerId, position, garrison } = town
  if (countUnits(garrison) === 0 && countUnits(attacker.army) > 0) {
    return unopposed(state)
  }
  const result = fight(
    state,
    contender(state, attacker, rules),
    { playerId: ownerId, position, army: garrison, assignedPoints: null },
    rules,
  )
  const defended = updateTown(state, { ...town, garrison: result.defender })
  return settleAttacker(defended, attacker, result, rules)
}

function contender(state: GameState, hero: Hero, rules: MatchRules): Contender {
  const { ownerId, position, army, damageBonus, defenseBonus } = hero
  if (position === null) {
    throw new Error('A hero that is not on the board cannot fight')
  }
  const worn = artifactModifiers(state, hero, rules)
  const assignedPoints = damageBonus + defenseBonus + worn.damage + worn.defense
  return { playerId: ownerId, position, army, assignedPoints }
}

function settleAttacker(
  state: GameState,
  attacker: Hero,
  { winner, attacker: army, hitPointsLost, percent, messages }: FightResult,
  rules: MatchRules,
): Stage {
  return {
    state:
      winner === 'defender'
        ? loseHero(state, attacker)
        : updateHero(
            state,
            awardExperience(
              { ...attacker, army },
              hitPointsLost,
              percent.attacker,
              rules.balance.heroes,
            ),
          ),
    messages,
    isWon: winner === 'attacker',
  }
}
