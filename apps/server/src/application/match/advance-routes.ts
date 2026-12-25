import type { Coord, Hero } from '@heroes/shared'
import { checkStep } from '../../modules/world/index.js'
import { attack, isHostile } from './attack.js'
import { tickBattle } from '../battle/index.js'
import { changeTurnWhenDone } from './change-turn.js'
import { enterTile } from './enter-tile.js'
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
  const battle = tickBattle(current, rules)
  messages.push(...battle.messages)
  return { state: changeTurnWhenDone(battle.state, rules), messages }
}

function takeStep(
  state: GameState,
  hero: Hero,
  target: Coord,
  rest: Coord[],
  rules: MatchRules,
): MatchUpdate {
  const step = checkStep(state.world, target, heroPositions(state))
  if (step.kind === 'blocked') {
    return quietly(stopRoute(state, hero))
  }
  // A step that the hero cannot pay for does not happen; the route ends here (FR-015).
  if (hero.movementRemaining < step.cost) {
    return quietly(stopRoute(state, hero))
  }
  switch (step.kind) {
    case 'occupied':
      return requireHero(state, step.heroId).ownerId === hero.ownerId
        ? quietly(stopRoute(state, hero))
        : attack(state, hero, target, rules)
    case 'free':
      return step.object !== null && isHostile(state, hero, step.object.value)
        ? attack(state, hero, target, rules)
        : quietly(
            enterTile(state, payStep(hero, rest, step.cost), target, rules),
          )
  }
}

function quietly(state: GameState): MatchUpdate {
  return { state, messages: [] }
}

function stopRoute(state: GameState, hero: Hero): GameState {
  return updateHero(state, { ...hero, activePath: null })
}

/** Pays the entered tile's cost; the route goes on while steps and points remain. */
function payStep(hero: Hero, rest: Coord[], cost: number): Hero {
  const movementRemaining = hero.movementRemaining - cost
  const goesOn = rest.length > 0 && movementRemaining > 0
  return { ...hero, movementRemaining, activePath: goesOn ? rest : null }
}
