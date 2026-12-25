import type { Coord, Hero } from '@heroes/shared'
import { objectAt } from '../../modules/world/index.js'
import { collectObject } from './collect-object.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { updateHero } from './state-access.js'
import { exploreAround } from './vision.js'

/**
 * Puts a hero on a tile without enemies, where it looks around and collects.
 * Any object ends the route, even one that stays on the map.
 */
export function enterTile(
  state: GameState,
  hero: Hero,
  target: Coord,
  rules: MatchRules,
): GameState {
  const object = objectAt(state.world, target)
  const left =
    hero.position === null
      ? state
      : {
          ...state,
          trails: {
            ...state.trails,
            [hero.id]: [...(state.trails[hero.id] ?? []), hero.position],
          },
        }
  const arrived = exploreAround(
    updateHero(left, {
      ...hero,
      position: target,
      activePath: object === null ? hero.activePath : null,
    }),
    hero.ownerId,
    target,
    rules,
  )
  return object === null
    ? arrived
    : collectObject(arrived, hero.id, object, rules)
}
