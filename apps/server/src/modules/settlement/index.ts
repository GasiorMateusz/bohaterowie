import type {
  Army,
  Coord,
  Hero,
  HeroId,
  PlayerId,
  Town,
  TownId,
  UnitTypeId,
} from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'
import type { Resources } from '../economy/index.js'

export interface RecruitableUnit {
  cost: Resources
  weeklyGrowth: number
}

export type UnitCatalog = Readonly<Record<UnitTypeId, RecruitableUnit>>

export const createTown: (options: {
  id: TownId
  ownerId: PlayerId
  position: Coord
  garrison: Army
  units: UnitCatalog
  /** Weeks of growth that are in the pool from the start. */
  startingPoolWeeks: number
}) => Town = () => notImplemented('settlement.createTown')

/** Adds one week of growth, up to `maximumPoolWeeks` weeks for each unit. */
export const growRecruits: (
  town: Town,
  maximumPoolWeeks: number,
) => Town = () => notImplemented('settlement.growRecruits')

/**
 * Pays for units and moves them from the pool to the garrison. ILLEGAL_ACTION
 * for an unknown unit, a count that is not a positive integer, or a count above
 * the pool; INSUFFICIENT_RESOURCES when the player cannot pay.
 */
export const recruit: (
  town: Town,
  resources: Resources,
  order: { unitTypeId: UnitTypeId; count: number },
  units: UnitCatalog,
) => Result<{ town: Town; resources: Resources }> = () =>
  notImplemented('settlement.recruit')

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
export const hireHero: (
  town: Town,
  ownHeroes: readonly Hero[],
  heroId: HeroId,
  resources: Resources,
  rules: HireRules,
) => Result<{ hero: Hero; resources: Resources }> = () =>
  notImplemented('settlement.hireHero')
