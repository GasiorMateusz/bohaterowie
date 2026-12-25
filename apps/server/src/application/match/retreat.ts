import type { Coord, Hero, HeroId } from '@heroes/shared'
import { createRandom, parseRandomState } from '../../kernel/index.js'
import { checkStep } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { heroPositions, requireHero, updateHero } from './state-access.js'
import { exploreAround } from './vision.js'

/** The 8 neighbours of a tile. */
const directions: readonly Coord[] = [-1, 0, 1].flatMap((y) =>
  [-1, 0, 1].flatMap((x) => (x === 0 && y === 0 ? [] : [{ x, y }])),
)

/**
 * Moves a hero that retreated from a battle, without spending its movement. An
 * attacker walks its trail back; a defender, or a hero that did not move, goes
 * in one random direction. The hero stops before anything it cannot walk over.
 */
export function retreatHero(
  state: GameState,
  heroId: HeroId,
  side: 'attacker' | 'defender',
  rules: MatchRules,
): GameState {
  const trail = state.trails[heroId] ?? []
  return side === 'attacker' && trail.length > 0
    ? walkBack(state, heroId, trail, rules)
    : flee(state, heroId, rules)
}

function walkBack(
  state: GameState,
  heroId: HeroId,
  trail: readonly Coord[],
  rules: MatchRules,
): GameState {
  let current = state
  let movement = rules.balance.heroes.retreatMovement
  const left = [...trail]
  for (let tile = left.at(-1); tile !== undefined; tile = left.at(-1)) {
    const cost = freeStepCost(current, heroId, tile)
    if (cost === null || cost > movement) break
    movement -= cost
    left.pop()
    current = moveTo(current, requireHero(current, heroId), tile, rules)
  }
  return { ...current, trails: { ...current.trails, [heroId]: left } }
}

/** Takes up to `retreatMovement` steps, whatever the tiles cost. */
function flee(state: GameState, heroId: HeroId, rules: MatchRules): GameState {
  const start = requireHero(state, heroId).position
  if (start === null) return state
  // Only a direction whose first step is free can get the hero away.
  const open = directions.filter(
    ({ x, y }) =>
      freeStepCost(state, heroId, { x: start.x + x, y: start.y + y }) !== null,
  )
  if (open.length === 0) {
    return { ...state, trails: { ...state.trails, [heroId]: [] } }
  }
  const random = createRandom(parseRandomState(state.rngState))
  const direction = open[random.integer(0, open.length - 1)]
  if (direction === undefined) throw new Error('No retreat direction')
  // The old trail no longer leads to where the hero will stand.
  let current: GameState = {
    ...state,
    rngState: random.state(),
    trails: { ...state.trails, [heroId]: [] },
  }
  for (let step = 0; step < rules.balance.heroes.retreatMovement; step += 1) {
    const hero = requireHero(current, heroId)
    if (hero.position === null) break
    const tile = {
      x: hero.position.x + direction.x,
      y: hero.position.y + direction.y,
    }
    if (freeStepCost(current, heroId, tile) === null) break
    current = moveTo(current, hero, tile, rules)
  }
  return current
}

/** Null for the map edge, an obstacle, a map object, or another hero. */
function freeStepCost(
  state: GameState,
  heroId: HeroId,
  tile: Coord,
): number | null {
  const others = new Map(
    [...heroPositions(state)].filter(([, id]) => id !== heroId),
  )
  const step = checkStep(state.world, tile, others)
  return step.kind === 'free' && step.object === null ? step.cost : null
}

function moveTo(
  state: GameState,
  hero: Hero,
  position: Coord,
  rules: MatchRules,
): GameState {
  const moved = updateHero(state, { ...hero, position, activePath: null })
  return exploreAround(moved, hero.ownerId, position, rules)
}
