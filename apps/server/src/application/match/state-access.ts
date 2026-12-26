import type { Hero, HeroId, PlayerId, OwnTown, TownId } from '@heroes/shared'
import { coordKey } from '../../modules/world/index.js'
import type { GameState, MatchPlayer } from './game-state.js'

/** For ids that come from the state itself; a missing one is a defect. */
export function requireHero(state: GameState, heroId: HeroId): Hero {
  const hero = state.heroes[heroId]
  if (hero === undefined) throw new Error(`The match has no hero "${heroId}"`)
  return hero
}

export function requirePlayer(
  state: GameState,
  playerId: PlayerId,
): MatchPlayer {
  const player = state.players[playerId]
  if (player === undefined) {
    throw new Error(`The match has no player "${playerId}"`)
  }
  return player
}

export function townOf(state: GameState, { townId }: MatchPlayer): OwnTown {
  return requireTown(state, townId)
}

export function requireTown(state: GameState, townId: TownId): OwnTown {
  const town = state.towns[townId]
  if (town === undefined) throw new Error(`The match has no town "${townId}"`)
  return town
}

export function heroesOf(state: GameState, player: MatchPlayer): Hero[] {
  return player.heroIds.map((heroId) => requireHero(state, heroId))
}

/** Active heroes of both players by the `coordKey` of their position. */
export function heroPositions(state: GameState): ReadonlyMap<string, HeroId> {
  return new Map(
    Object.values(state.heroes).flatMap(({ id, position }) =>
      position === null ? [] : [[coordKey(position), id] as const],
    ),
  )
}

/**
 * Replaces a hero and keeps `routeOrder` in step with its route: a new route
 * goes to the end, and a hero without a route is not listed.
 */
export function updateHero(state: GameState, hero: Hero): GameState {
  const isListed = state.routeOrder.includes(hero.id)
  const others = () => state.routeOrder.filter((id) => id !== hero.id)
  const routeOrder =
    hero.activePath === null
      ? others()
      : isListed
        ? state.routeOrder
        : [...state.routeOrder, hero.id]
  return {
    ...state,
    heroes: { ...state.heroes, [hero.id]: hero },
    routeOrder,
  }
}

export function updatePlayer(state: GameState, player: MatchPlayer): GameState {
  return { ...state, players: { ...state.players, [player.id]: player } }
}

export function updateTown(state: GameState, town: OwnTown): GameState {
  return { ...state, towns: { ...state.towns, [town.id]: town } }
}
