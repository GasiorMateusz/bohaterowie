import type {
  BattleView,
  OwnTown,
  PlayerId,
  Town,
  VisibleEnemyView,
} from '@heroes/shared'
import {
  coordKey,
  projectTiles,
  type CellSet,
} from '../../modules/world/index.js'
import { projectBattle } from '../battle/index.js'
import type { GameState, MatchPlayer } from './game-state.js'
import type { MatchRules, PlayerProjection } from './match-types.js'
import { heroesOf, requirePlayer, townOf } from './state-access.js'
import { orderBuildings, orderRecruits, orderStacks } from './unit-order.js'
import { visibleTo } from './vision.js'

/**
 * Everything that one player may know, and nothing else. Key and element order
 * depend only on visible facts, because the caller compares the serialized
 * projections to find out whether the player can see a change.
 */
export function projectPlayer(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): PlayerProjection {
  const player = requirePlayer(state, playerId)
  const heroes = heroesOf(state, player)
  const visible = visibleTo(state, playerId, rules)
  return {
    matchId: state.matchId,
    phase: state.phase,
    turn: state.turns.turn,
    week: state.turns.week,
    tiles: projectTiles(state.world, player.explored, visible),
    ownPlayer: {
      id: playerId,
      ready: state.turns.ready[playerId] ?? false,
      resources: player.resources,
      heroes,
      town: ownTownView(townOf(state, player), rules),
    },
    visibleEnemies: Object.values(state.players)
      .filter(({ id }) => id !== playerId)
      .flatMap((enemy) => projectEnemy(state, enemy, visible, rules)),
    ...(state.result === null ? {} : { result: state.result }),
    ...withBattle(state, playerId, rules),
  }
}

function withBattle(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): { battle?: BattleView } {
  const battle = projectBattle(state, playerId, rules)
  return battle === undefined ? {} : { battle }
}

/** Empty when nothing of the enemy is in sight. */
function projectEnemy(
  state: GameState,
  enemy: MatchPlayer,
  visible: CellSet,
  rules: MatchRules,
): VisibleEnemyView[] {
  const heroes = heroesOf(state, enemy).flatMap(({ id, position, army }) =>
    position !== null && visible.has(coordKey(position))
      ? [{ id, position, army: { stacks: orderStacks(army.stacks, rules) } }]
      : [],
  )
  const town = townOf(state, enemy)
  const seesTown = visible.has(coordKey(town.position))
  if (heroes.length === 0 && !seesTown) return []
  return [
    {
      playerId: enemy.id,
      heroes,
      ...(seesTown ? { town: projectTown(town, rules) } : {}),
    },
  ]
}

/** All of an enemy town is visible, but not how it came to be so. */
function projectTown(town: OwnTown, rules: MatchRules): Town {
  const { builtToday: _, ...visible } = ownTownView(town, rules)
  void _
  return {
    ...visible,
    garrison: { stacks: orderStacks(town.garrison.stacks, rules) },
    availableRecruits: orderRecruits(town.availableRecruits, rules),
  }
}

function ownTownView(town: OwnTown, rules: MatchRules): OwnTown {
  return {
    ...town,
    buildings: orderBuildings(town.buildings, rules),
    weeklyGrowth: orderRecruits(town.weeklyGrowth, rules),
  }
}
