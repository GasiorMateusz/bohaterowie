import type { Hero, HeroId, Town } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { spend, type Resources } from '../economy/index.js'
import { activateHero } from '../heroes/index.js'

export interface HireRules {
  price: Resources
  activeHeroLimit: number
  movementPerTurn: number
}

/**
 * Hires an available hero or buys back a defeated one onto the town tile.
 * Checked in this order: ILLEGAL_ACTION
 * when the hero is not one of `ownHeroes`; HERO_LIMIT; ILLEGAL_ACTION when it
 * is already active; TOWN_OCCUPIED when an active hero stands on the town;
 * INSUFFICIENT_RESOURCES.
 */
export function hireHero(
  town: Town,
  ownHeroes: readonly Hero[],
  heroId: HeroId,
  resources: Resources,
  rules: HireRules,
): Result<{ hero: Hero; resources: Resources }> {
  const hero = ownHeroes.find(({ id }) => id === heroId)
  if (!hero) {
    return reject('ILLEGAL_ACTION', 'This hero is not yours')
  }
  const activeHeroes = ownHeroes.filter(({ status }) => status === 'active')
  if (activeHeroes.length >= rules.activeHeroLimit) {
    return reject('HERO_LIMIT', 'You cannot have more active heroes')
  }
  if (hero.status === 'active') {
    return reject('ILLEGAL_ACTION', 'This hero is already active')
  }
  if (
    activeHeroes.some(
      ({ position }) =>
        position?.x === town.position.x && position.y === town.position.y,
    )
  ) {
    return reject('TOWN_OCCUPIED', 'Another hero stands on the town tile')
  }

  const payment = spend(resources, rules.price)
  if (!payment.ok) return payment
  return accept({
    hero: activateHero(hero, town.position, rules.movementPerTurn),
    resources: payment.value,
  })
}
