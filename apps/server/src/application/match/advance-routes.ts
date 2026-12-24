import type { Coord, Hero } from '@heroes/shared'
import { checkStep } from '../../modules/world/index.js'
import { changeTurnWhenDone } from './change-turn.js'
import { collectObject } from './collect-object.js'
import { exploreAround } from './explore.js'
import type { GameState } from './game-state.js'
import type { MatchRules, MatchUpdate, PrivateMessage } from './match-types.js'
import { heroPositions, requireHero, updateHero } from './state-access.js'

/**
 * One movement tick: at most one step for each active route, in the order in
 * which the routes were accepted. Every step sees the board that the previous
 * one left behind. Returns the same state when nobody is on the way.
 */
export function advanceRoutes(
  state: GameState,
  rules: MatchRules,
): MatchUpdate {
  let current = state
  const messages: PrivateMessage[] = []
  for (const heroId of state.routeOrder) {
    const hero = requireHero(current, heroId)
    const [target, ...rest] = hero.activePath ?? []
    // An earlier step of this tick may have ended this route or the match.
    if (target === undefined || current.phase === 'ended') continue
    const update = takeStep(current, hero, target, rest, rules)
    current = update.state
    messages.push(...update.messages)
  }
  return { state: changeTurnWhenDone(current, rules), messages }
}

function takeStep(
  state: GameState,
  hero: Hero,
  target: Coord,
  rest: Coord[],
  rules: MatchRules,
): MatchUpdate {
  const step = checkStep(state.world, target, heroPositions(state))
  switch (step.kind) {
    case 'blocked':
      return quietly(stopRoute(state, hero))
    case 'occupied':
      return requireHero(state, step.heroId).ownerId === hero.ownerId
        ? quietly(stopRoute(state, hero))
        : meet(state, hero)
    case 'free': {
      if (step.object === null) {
        return quietly(moveTo(state, hero, target, rest, rules))
      }
      const { value } = step.object
      const isHarmless =
        value.kind === 'resource' ||
        value.kind === 'item' ||
        (value.kind === 'town' &&
          state.towns[value.townId]?.ownerId === hero.ownerId)
      if (!isHarmless) return meet(state, hero)
      // Any object ends the route, even one that stays on the map.
      const entered = moveTo(state, hero, target, [], rules)
      return quietly(collectObject(entered, hero.id, step.object, rules))
    }
  }
}

/**
 * The hero is about to fight for the next tile: against a hero, a camp, a
 * neutral group, or a town. P11 resolves the combat here; until then the hero
 * stops in front of the tile.
 */
function meet(state: GameState, hero: Hero): MatchUpdate {
  return quietly(stopRoute(state, hero))
}

function quietly(state: GameState): MatchUpdate {
  return { state, messages: [] }
}

function stopRoute(state: GameState, hero: Hero): GameState {
  return updateHero(state, { ...hero, activePath: null })
}

/** Costs one point; the route goes on while steps and points remain. */
function moveTo(
  state: GameState,
  hero: Hero,
  target: Coord,
  rest: Coord[],
  rules: MatchRules,
): GameState {
  const movementRemaining = hero.movementRemaining - 1
  const moved = updateHero(state, {
    ...hero,
    position: target,
    movementRemaining,
    activePath: rest.length > 0 && movementRemaining > 0 ? rest : null,
  })
  return exploreAround(moved, hero.ownerId, target, rules)
}
