import type {
  Army,
  Coord,
  Hero,
  HeroId,
  ItemId,
  ItemTransfer,
  PlayerId,
  UnitStack,
  UnitTransfer,
  UnitTypeId,
} from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'

/** Builds an army from unit counts and leaves out zero counts. */
export const createArmy: (
  units: Partial<Record<UnitTypeId, number>>,
) => Army = () => notImplemented('heroes.createArmy')

export const addUnits: (
  army: Army,
  stacks: readonly UnitStack[],
) => Army = () => notImplemented('heroes.addUnits')

export const countUnits: (army: Army) => number = () =>
  notImplemented('heroes.countUnits')

/** An off-board hero without army or items. */
export const createHero: (id: HeroId, ownerId: PlayerId) => Hero = () =>
  notImplemented('heroes.createHero')

/**
 * Puts an off-board hero on the board with full movement. Its army and
 * inventory stay as they are, which is empty for a hired or bought-back hero.
 */
export const activateHero: (
  hero: Hero,
  position: Coord,
  movementPerTurn: number,
) => Hero = () => notImplemented('heroes.activateHero')

/**
 * Removes the hero from the board: status `defeated`, no position, army, items,
 * movement, or route. The caller places the dropped items on the map.
 */
export const defeatHero: (hero: Hero) => {
  hero: Hero
  droppedItems: ItemId[]
} = () => notImplemented('heroes.defeatHero')

/** Restores full movement of an active hero; returns any other unchanged. */
export const renewMovement: (
  hero: Hero,
  movementPerTurn: number,
) => Hero = () => notImplemented('heroes.renewMovement')

/** INVENTORY_FULL when the hero already carries `inventoryLimit` items. */
export const pickUpItem: (
  hero: Hero,
  itemId: ItemId,
  inventoryLimit: number,
) => Result<Hero> = () => notImplemented('heroes.pickUpItem')

export interface ExchangeSide {
  army: Army
  /** Null for a garrison, which cannot hold items. */
  inventory: ItemId[] | null
}

/**
 * Applies all transfers or none. Only the final result is checked against the
 * inventory limit, so two full heroes can swap items. ILLEGAL_ACTION when a
 * side gives units or items it does not have, when an item goes to a garrison,
 * and when the exchange would change nothing: an accepted command must change
 * the sender's view. Who may meet for an exchange is the caller's concern.
 */
export const exchange: (
  source: ExchangeSide,
  target: ExchangeSide,
  transfers: {
    units: readonly UnitTransfer[]
    items: readonly ItemTransfer[]
  },
  inventoryLimit: number,
) => Result<{ source: ExchangeSide; target: ExchangeSide }> = () =>
  notImplemented('heroes.exchange')
