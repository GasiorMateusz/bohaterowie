import type { Coord, Hero, HeroId, ItemId, PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

/** An off-board hero without army or items. */
export function createHero(id: HeroId, ownerId: PlayerId): Hero {
  return {
    id,
    ownerId,
    status: 'available',
    position: null,
    movementRemaining: 0,
    army: { stacks: [] },
    inventory: [],
    equipment: {},
    activePath: null,
    experience: 0,
    level: 1,
    statPoints: 0,
    damageBonus: 0,
    defenseBonus: 0,
  }
}

/**
 * Puts an off-board hero on the board with full movement. Its army and
 * inventory stay as they are, which is empty for a hired or bought-back hero.
 */
export function activateHero(
  hero: Hero,
  position: Coord,
  movementPerTurn: number,
): Hero {
  return {
    ...hero,
    status: 'active',
    position,
    movementRemaining: movementPerTurn,
    activePath: null,
  }
}

/**
 * Removes the hero from the board: status `defeated`, no position, army, items,
 * movement, or route. Experience, level and points stay with the hero. The
 * caller places the dropped items on the map.
 */
export function defeatHero(hero: Hero): {
  hero: Hero
  droppedItems: ItemId[]
} {
  return {
    hero: {
      ...createHero(hero.id, hero.ownerId),
      status: 'defeated',
      experience: hero.experience,
      level: hero.level,
      statPoints: hero.statPoints,
      damageBonus: hero.damageBonus,
      defenseBonus: hero.defenseBonus,
    },
    droppedItems: [...hero.inventory, ...Object.values(hero.equipment)],
  }
}

/** Restores full movement of an active hero; returns any other unchanged. */
export function renewMovement(hero: Hero, movementPerTurn: number): Hero {
  return hero.status === 'active'
    ? { ...hero, movementRemaining: movementPerTurn }
    : hero
}

/** INVENTORY_FULL when the hero already carries `inventoryLimit` items. */
export function pickUpItem(
  hero: Hero,
  itemId: ItemId,
  inventoryLimit: number,
): Result<Hero> {
  if (hero.inventory.length >= inventoryLimit) {
    return reject('INVENTORY_FULL', 'The hero cannot carry more items')
  }
  return accept({ ...hero, inventory: [...hero.inventory, itemId] })
}
