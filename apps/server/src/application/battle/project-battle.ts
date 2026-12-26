import type {
  BattleStackView,
  BattleView,
  Coord,
  PlayerId,
} from '@heroes/shared'
import {
  actableStacks,
  effectiveProfile,
  hexDistance,
  neighbours,
  occupiedBy,
  reachableHexes,
  sameHex,
  type Battle,
  type BattleSide,
  type BattleStack,
  type HexCoord,
  type UnitCombatProfile,
} from '../../modules/battle/index.js'
import type { GameState, MatchRules } from '../match/consequences.js'
import { combatProfiles } from './combat-profiles.js'

/**
 * What one participant of the running battle may see: both armies, its own
 * legal options, and which opponent stacks are still to act. Undefined for
 * players outside the battle.
 */
export function projectBattle(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): BattleView | undefined {
  const battle = state.battle
  // A surrender or disconnect ends the match while its battle is still open.
  if (battle === null || state.phase === 'ended') return undefined
  const viewerSide = sideOf(battle, playerId)
  if (viewerSide === undefined) return undefined
  const profiles = combatProfiles(rules.balance)
  const opponent = viewerSide === 'attacker' ? 'defender' : 'attacker'
  const ownActable = actableStacks(
    battle.stacks,
    profiles,
    battle.level,
  ).filter((stack) => stack.side === viewerSide)
  const legal = Object.fromEntries(
    ownActable.map((stack) => [
      stack.id,
      legalOptions(battle, profiles, stack),
    ]),
  )
  return {
    battleId: battle.id,
    round: battle.round,
    level: battle.level,
    status: battle.status,
    viewerSide,
    battlefield: {
      size: battle.battlefield.size,
      impassable: battle.battlefield.impassable.map(toCoord),
    },
    stacks: battle.stacks.map((stack) => toStackView(stack, profiles)),
    heroLevels: battle.heroLevels,
    log: battle.log,
    canAct: ownActable.map((stack) => stack.id),
    pendingOpponentStackIds: battle.stacks
      .filter((stack) => stack.side === opponent && !stack.hasActed)
      .map((stack) => stack.id),
    legal,
    ...(battle.result === null ? {} : { result: battle.result }),
  }
}

function sideOf(battle: Battle, playerId: PlayerId): BattleSide | undefined {
  if (battle.attacker.playerId === playerId) return 'attacker'
  if (battle.defender.playerId === playerId) return 'defender'
  return undefined
}

function legalOptions(
  battle: Battle,
  profiles: Readonly<Record<string, UnitCombatProfile>>,
  stack: BattleStack,
): { moves: Coord[]; targets: string[] } {
  const base = profiles[stack.unitTypeId]
  if (!base) throw new Error(`No combat profile for ${stack.unitTypeId}`)
  const profile = effectiveProfile(stack, base)
  const reachable = reachableHexes(
    battle.battlefield,
    occupiedBy(battle, stack.id),
    stack.position,
    profile.speed,
  )
  const standing = [stack.position, ...reachable]
  const targets = battle.stacks
    .filter((enemy) => enemy.side !== stack.side && enemy.count > 0)
    .filter((enemy) =>
      profile.attackType === 'ranged'
        ? hexDistance(stack.position, enemy.position) <= profile.range
        : standing.some((hex) =>
            neighbours(enemy.position).some((next) => sameHex(next, hex)),
          ),
    )
    .map((enemy) => enemy.id)
  return { moves: reachable.map(toCoord), targets }
}

function toStackView(
  stack: BattleStack,
  profiles: Readonly<Record<string, UnitCombatProfile>>,
): BattleStackView {
  const base = profiles[stack.unitTypeId]
  if (!base) throw new Error(`No combat profile for ${stack.unitTypeId}`)
  const profile = effectiveProfile(stack, base)
  return {
    id: stack.id,
    side: stack.side,
    unitTypeId: stack.unitTypeId,
    count: stack.count,
    health: stack.health,
    position: toCoord(stack.position),
    level: stack.level,
    damage: profile.damageStrength,
    defense: profile.defense,
    unitHealth: profile.unitHealth,
    speed: profile.speed,
    initiative: profile.initiative,
    hasActed: stack.hasActed,
    isDefending: stack.isDefending,
  }
}

/** Wire coordinates are axial: x is q and y is r. */
function toCoord(hex: HexCoord): Coord {
  return { x: hex.q, y: hex.r }
}
