import type {
  Army,
  Coord,
  PlayerId,
  Town,
  TownId,
  UnitTypeId,
} from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { multiplyCost, spend, type Resources } from '../economy/index.js'
import { addUnits } from '../heroes/index.js'

export interface RecruitableUnit {
  cost: Resources
  weeklyGrowth: number
}

export type UnitCatalog = Readonly<Record<UnitTypeId, RecruitableUnit>>

export function createTown(options: {
  id: TownId
  ownerId: PlayerId
  position: Coord
  garrison: Army
  units: UnitCatalog
  /** Weeks of growth that are in the pool from the start. */
  startingPoolWeeks: number
}): Town {
  const { units, startingPoolWeeks, ...town } = options
  const growth = Object.entries(units).map(
    ([unitTypeId, { weeklyGrowth }]) => [unitTypeId, weeklyGrowth] as const,
  )
  return {
    ...town,
    weeklyGrowth: Object.fromEntries(growth),
    availableRecruits: Object.fromEntries(
      growth.map(([unitTypeId, weekly]) => [
        unitTypeId,
        weekly * startingPoolWeeks,
      ]),
    ),
  }
}

/** Adds one week of growth, up to `maximumPoolWeeks` weeks for each unit. */
export function growRecruits(town: Town, maximumPoolWeeks: number): Town {
  const availableRecruits = { ...town.availableRecruits }
  for (const [unitTypeId, weekly = 0] of Object.entries(town.weeklyGrowth)) {
    availableRecruits[unitTypeId] = Math.min(
      (availableRecruits[unitTypeId] ?? 0) + weekly,
      weekly * maximumPoolWeeks,
    )
  }
  return { ...town, availableRecruits }
}

/**
 * Pays for units and moves them from the pool to the garrison. ILLEGAL_ACTION
 * for an unknown unit, a count that is not a positive integer, or a count above
 * the pool; INSUFFICIENT_RESOURCES when the player cannot pay.
 */
export function recruit(
  town: Town,
  resources: Resources,
  order: { unitTypeId: UnitTypeId; count: number },
  units: UnitCatalog,
): Result<{ town: Town; resources: Resources }> {
  const { unitTypeId, count } = order
  // The id comes from a client, so 'constructor' must not match a prototype.
  const unit = Object.hasOwn(units, unitTypeId) ? units[unitTypeId] : undefined
  if (!unit) {
    return reject('ILLEGAL_ACTION', 'The town does not offer this unit')
  }
  if (!Number.isSafeInteger(count) || count <= 0) {
    return reject('ILLEGAL_ACTION', 'A unit count must be a positive integer')
  }
  const available = town.availableRecruits[unitTypeId] ?? 0
  if (count > available) {
    return reject('ILLEGAL_ACTION', 'The town does not have that many recruits')
  }

  const payment = spend(resources, multiplyCost(unit.cost, count))
  if (!payment.ok) return payment
  return accept({
    town: {
      ...town,
      garrison: addUnits(town.garrison, [{ unitTypeId, count }]),
      availableRecruits: {
        ...town.availableRecruits,
        [unitTypeId]: available - count,
      },
    },
    resources: payment.value,
  })
}
