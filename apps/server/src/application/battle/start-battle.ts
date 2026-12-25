import type { Army, HeroId } from '@heroes/shared'
import {
  accept,
  createRandom,
  reject,
  type Result,
} from '../../kernel/index.js'
import {
  createBattle,
  createStack,
  generateBattlefield,
  startSchedule,
  type BattleDefender,
  type BattleStack,
  type HexCoord,
  type UnitCombatProfile,
} from '../../modules/battle/index.js'
import type {
  BattleTarget,
  GameState,
  MatchRules,
} from '../match/consequences.js'
import { requireHero, requireTown } from '../match/consequences.js'
import { combatProfiles } from './combat-profiles.js'

/** One side of a battle as it stands before it starts. */
interface Side {
  playerId: string
  army: Army
  defender: BattleDefender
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
  const seed = Number.parseInt(state.rngState, 16)
  if (!Number.isInteger(seed)) {
    throw new Error('The match has no valid random state')
  }

  const random = createRandom(seed)
  const field = generateBattlefield(
    {
      size: rules.balance.battle.battlefieldSize,
      attackerCount: attacker.army.stacks.length,
      defenderCount: defender.army.stacks.length,
    },
    random,
  )
  const battleId = rules.createId()
  const profiles = combatProfiles(rules.balance)
  const stacks = [
    ...placeSide(
      battleId,
      'attacker',
      attacker.army,
      field.start.attacker,
      profiles,
    ),
    ...placeSide(
      battleId,
      'defender',
      defender.army,
      field.start.defender,
      profiles,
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
  })
  return accept({ ...state, battle, rngState: random.state() })
}

function placeSide(
  battleId: string,
  side: 'attacker' | 'defender',
  army: Army,
  starts: readonly HexCoord[],
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): BattleStack[] {
  return army.stacks.map((unit, index) => {
    const start = starts[index]
    if (start === undefined) {
      throw new Error('Not enough start hexes for the armies')
    }
    const profile = profiles[unit.unitTypeId]
    if (!profile) throw new Error(`No battle profile for ${unit.unitTypeId}`)
    return createStack({
      id: `${battleId}:${side}:${unit.unitTypeId}`,
      side,
      unitTypeId: unit.unitTypeId,
      count: unit.count,
      position: start,
      profile,
    })
  })
}

function sideOfTarget(state: GameState, target: BattleTarget): Side {
  if (target.kind === 'hero') {
    const hero = requireHero(state, target.heroId)
    return {
      playerId: hero.ownerId,
      army: hero.army,
      defender: { kind: 'hero', playerId: hero.ownerId, heroId: hero.id },
    }
  }
  const town = requireTown(state, target.townId)
  return {
    playerId: town.ownerId,
    army: town.garrison,
    defender: { kind: 'town', playerId: town.ownerId, townId: town.id },
  }
}
