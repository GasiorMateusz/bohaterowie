import type {
  Army,
  BattleView,
  ItemId,
  OwnTown,
  PlayerId,
  TileView,
  Town,
  VisibleEnemyView,
} from '@heroes/shared'
import {
  coordKey,
  projectTiles,
  type CellSet,
} from '../../modules/world/index.js'
import { experienceToNext, unitLevel } from '../../modules/heroes/index.js'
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
  const town = ownTownView(townOf(state, player), rules)
  return {
    matchId: state.matchId,
    phase: state.phase,
    turn: state.turns.turn,
    week: state.turns.week,
    tiles: projectTiles(state.world, player.explored, visible).map((tile) =>
      nameArtifact(state, tile),
    ),
    ownPlayer: {
      id: playerId,
      ready: state.turns.ready[playerId] ?? false,
      resources: player.resources,
      heroes: heroes.map((hero) => ({
        ...hero,
        army: withLevels(hero.army, rules),
      })),
      town: { ...town, garrison: withLevels(town.garrison, rules) },
      artifacts: artifactTypes(
        state,
        heroes.flatMap(({ inventory, equipment }) => [
          ...inventory,
          ...Object.values(equipment),
        ]),
      ),
    },
    visibleEnemies: Object.values(state.players)
      .filter(({ id }) => id !== playerId)
      .flatMap((enemy) => projectEnemy(state, enemy, visible, rules)),
    ...(state.result === null ? {} : { result: state.result }),
    ...withBattle(state, playerId, rules),
  }
}

function artifactTypes(
  state: GameState,
  itemIds: readonly ItemId[],
): Record<ItemId, string> {
  return Object.fromEntries(
    [...itemIds].sort().map((id) => [id, typeIdOf(state, id)]),
  )
}

/** Adds the type of an artifact that lies on a tile or waits in a camp. */
function nameArtifact(state: GameState, tile: TileView): TileView {
  const object = tile.visibleObject
  const itemId =
    object?.kind === 'item'
      ? object.itemId
      : object?.kind === 'camp'
        ? object.artifactId
        : undefined
  if (itemId === undefined) return tile
  if (object?.kind !== 'item' && object?.kind !== 'camp') return tile
  return {
    ...tile,
    visibleObject: { ...object, artifactType: typeIdOf(state, itemId) },
  }
}

function typeIdOf(state: GameState, itemId: ItemId): string {
  const item = state.items[itemId]
  if (item === undefined) throw new Error(`The match has no item "${itemId}"`)
  return item.typeId
}

function withBattle(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): { battle?: BattleView } {
  const battle = projectBattle(state, playerId, rules)
  return battle === undefined ? {} : { battle }
}

/** The owner is told the levels, so that the client needs no thresholds. */
function withLevels({ stacks }: Army, { balance }: MatchRules): Army {
  const { levels } = balance.unitExperience
  return {
    stacks: stacks.map((stack) => ({
      ...stack,
      level: unitLevel(stack, levels),
      experienceToNext: experienceToNext(stack, levels),
    })),
  }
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
