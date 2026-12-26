import type { Army, Coord, Hero, HeroId, UnitStack } from '@heroes/shared'
import {
  accept,
  createRandom,
  parseRandomState,
  reject,
  type Result,
} from '../../kernel/index.js'
import {
  createBattle,
  createStack,
  generateBattlefield,
  startSchedule,
  type BattleDefender,
  type BattleSide,
  type BattleStack,
  type HexCoord,
  type UnitCombatProfile,
} from '../../modules/battle/index.js'
import type {
  BattleTarget,
  GameState,
  MatchRules,
} from '../match/consequences.js'
import { unitLevel } from '../../modules/heroes/index.js'
import { objectAt } from '../../modules/world/index.js'
import type { UnitLevel } from '../../config/balance.js'
import {
  artifactModifiers,
  requireHero,
  requireTown,
  updateHero,
} from '../match/consequences.js'
import { combatProfiles } from './combat-profiles.js'

/** One side of a battle as it stands before it starts. */
interface Side {
  playerId: string
  army: Army
  defender: BattleDefender
  /** Undefined for a garrison. */
  hero: Hero | undefined
}

/**
 * Starts a battle between a hero and a hero or town garrison. Both armies must
 * have units; an empty army is not a battle (the caller decides that). The
 * battle takes the match's random sequence and the state is written back.
 */
export function startBattle(
  state: GameState,
  attackerHeroId: HeroId,
  target: BattleTarget,
  rules: MatchRules,
): Result<GameState> {
  if (state.battle !== null) {
    return reject('INVALID_PHASE', 'A battle is already running')
  }
  const attacker = requireHero(state, attackerHeroId)
  if (attacker.position === null) {
    return reject(
      'ILLEGAL_ACTION',
      'A hero that is not on the board cannot fight',
    )
  }
  const defender = sideOfTarget(state, target)
  const random = createRandom(parseRandomState(state.rngState))
  // Stacks are placed in a fixed order, so the layout does not depend on the
  // order in which an army happened to collect its units.
  const attackerStacks = canonicalStacks(attacker.army)
  const defenderStacks = canonicalStacks(defender.army)
  const generated = generateBattlefield(
    {
      size: rules.balance.battle.battlefieldSize,
      attackerCount: attackerStacks.length,
      defenderCount: defenderStacks.length,
      obstaclePercent: rules.balance.battle.obstaclePercent,
      maxAttempts: rules.balance.battle.maxGenerationAttempts,
    },
    random,
  )
  // Nothing is written back on failure, so the match stays as it was.
  if (!generated.ok) {
    return reject(generated.violation.code, generated.violation.message)
  }
  const field = generated.value
  const battleId = rules.createId()
  const profiles = combatProfiles(rules.balance)
  const stacks = [
    ...placeSide(
      battleId,
      'attacker',
      attackerStacks,
      field.start.attacker,
      profiles,
      stackBonuses(state, attacker, rules),
      rules.balance.unitExperience.levels,
    ),
    ...placeSide(
      battleId,
      'defender',
      defenderStacks,
      field.start.defender,
      profiles,
      defender.hero && stackBonuses(state, defender.hero, rules),
      rules.balance.unitExperience.levels,
    ),
  ]
  const started = startSchedule(stacks, profiles)
  const battle = createBattle({
    id: battleId,
    attacker: { playerId: attacker.ownerId, heroId: attacker.id },
    defender: defender.defender,
    battlefield: field.battlefield,
    stacks: started.stacks,
    schedule: started.schedule,
    rngState: random.state(),
    retreatBlocked: retreatBlocked(state, attacker.position, target),
    heroLevels: {
      attacker: attacker.level,
      ...(defender.hero ? { defender: defender.hero.level } : {}),
    },
  })
  // Neither hero may keep walking while the battle runs.
  const stopped =
    target.kind === 'hero' ? stopRoute(state, target.heroId) : state
  return accept({ ...stopped, battle, rngState: random.state() })
}

/** A hero that stands in a town cannot retreat; a town garrison never can. */
function retreatBlocked(
  state: GameState,
  attackerPosition: Coord | null,
  target: BattleTarget,
): BattleSide[] {
  const sides: BattleSide[] = []
  if (inTown(state, attackerPosition)) sides.push('attacker')
  if (target.kind === 'hero') {
    const defenderPosition = requireHero(state, target.heroId).position
    if (inTown(state, defenderPosition)) sides.push('defender')
  }
  return sides
}

function inTown(state: GameState, position: Coord | null): boolean {
  return (
    position !== null && objectAt(state.world, position)?.value.kind === 'town'
  )
}

function canonicalStacks(army: Army): UnitStack[] {
  return [...army.stacks].sort((a, b) =>
    a.unitTypeId < b.unitTypeId ? -1 : a.unitTypeId > b.unitTypeId ? 1 : 0,
  )
}

function placeSide(
  battleId: string,
  side: 'attacker' | 'defender',
  units: readonly UnitStack[],
  starts: readonly HexCoord[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  bonuses: StackBonuses | undefined,
  levels: readonly UnitLevel[],
): BattleStack[] {
  return units.map((unit, index) => {
    const start = starts[index]
    if (start === undefined) {
      throw new Error('Not enough start hexes for the armies')
    }
    const profile = profiles[unit.unitTypeId]
    if (!profile) throw new Error(`No battle profile for ${unit.unitTypeId}`)
    const level = unitLevel(unit, levels)
    const boost = levels[level - 1]
    return createStack({
      id: `${battleId}:${side}:${unit.unitTypeId}`,
      side,
      unitTypeId: unit.unitTypeId,
      count: unit.count,
      position: start,
      profile,
      ...bonuses,
      // The level boosts come on top of what the hero gives.
      damageBonus: (bonuses?.damageBonus ?? 0) + (boost?.damage ?? 0),
      defenseBonus: (bonuses?.defenseBonus ?? 0) + (boost?.defense ?? 0),
      speedBonus: (bonuses?.speedBonus ?? 0) + (boost?.speed ?? 0),
      level,
    })
  })
}

/** What a hero adds to every unit: level points and worn artifacts. */
export function stackBonuses(state: GameState, hero: Hero, rules: MatchRules) {
  const worn = artifactModifiers(state, hero, rules)
  return {
    damageBonus: hero.damageBonus + worn.damage,
    defenseBonus: hero.defenseBonus + worn.defense,
    healthBonus: worn.health,
    speedBonus: worn.speed,
    initiativeBonus: worn.initiative,
  }
}

type StackBonuses = ReturnType<typeof stackBonuses>

function stopRoute(state: GameState, heroId: HeroId): GameState {
  const hero = requireHero(state, heroId)
  return updateHero(state, { ...hero, activePath: null })
}

function sideOfTarget(state: GameState, target: BattleTarget): Side {
  if (target.kind === 'hero') {
    const hero = requireHero(state, target.heroId)
    return {
      playerId: hero.ownerId,
      army: hero.army,
      hero,
      defender: { kind: 'hero', playerId: hero.ownerId, heroId: hero.id },
    }
  }
  const town = requireTown(state, target.townId)
  return {
    playerId: town.ownerId,
    army: town.garrison,
    hero: undefined,
    defender: { kind: 'town', playerId: town.ownerId, townId: town.id },
  }
}
