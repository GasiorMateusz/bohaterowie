import type { Hero } from '@heroes/shared'
import { defeatHero } from '../../modules/heroes/index.js'
import { dropItems } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import { heroPositions, updateHero } from './state-access.js'

/** Takes a defeated hero off the board; its items fall around its tile. */
export function loseHero(state: GameState, hero: Hero): GameState {
  if (hero.position === null) {
    throw new Error('A hero that is not on the board cannot be defeated')
  }
  const { hero: defeated, droppedItems } = defeatHero(hero)
  const left = updateHero(state, defeated)
  const { world } = dropItems(
    left.world,
    hero.position,
    droppedItems,
    heroPositions(left),
  )
  const trails = Object.fromEntries(
    Object.entries(left.trails).filter(([heroId]) => heroId !== hero.id),
  )
  return { ...left, world, trails }
}
