import type { PlayerId, VisibleEnemyView } from '@heroes/shared'
import {
  coordKey,
  projectTiles,
  visibleCells,
  type CellSet,
} from '../../modules/world/index.js'
import type { GameState, MatchPlayer } from './game-state.js'
import type { MatchRules, PlayerProjection } from './match-types.js'
import { heroesOf, requirePlayer } from './state-access.js'

/**
 * Everything that one player may know, and nothing else. Key and element order
 * depend only on visible facts, because the caller compares the serialized
 * projections to find out whether the player can see a change.
 */
export function projectPlayer(
  state: GameState,
  playerId: PlayerId,
  { balance }: MatchRules,
): PlayerProjection {
  const player = requirePlayer(state, playerId)
  const heroes = heroesOf(state, player)
  const visible = visibleCells(
    state.world,
    heroes.flatMap(({ position }) => (position === null ? [] : [position])),
    balance.visionRadius,
  )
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
      town: townOf(state, player),
    },
    visibleEnemies: Object.values(state.players)
      .filter(({ id }) => id !== playerId)
      .flatMap((enemy) => projectEnemy(state, enemy, visible)),
    ...(state.result === null ? {} : { result: state.result }),
  }
}

/** Empty when nothing of the enemy is in sight. */
function projectEnemy(
  state: GameState,
  enemy: MatchPlayer,
  visible: CellSet,
): VisibleEnemyView[] {
  const heroes = heroesOf(state, enemy).flatMap(({ id, position, army }) =>
    position !== null && visible.has(coordKey(position))
      ? [{ id, position, army }]
      : [],
  )
  const town = townOf(state, enemy)
  const seesTown = visible.has(coordKey(town.position))
  if (heroes.length === 0 && !seesTown) return []
  return [{ playerId: enemy.id, heroes, ...(seesTown ? { town } : {}) }]
}

function townOf(state: GameState, { townId }: MatchPlayer) {
  const town = state.towns[townId]
  if (town === undefined) throw new Error(`The match has no town "${townId}"`)
  return town
}
