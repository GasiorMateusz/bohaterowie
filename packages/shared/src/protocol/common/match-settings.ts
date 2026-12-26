import type { ResourceType } from './ids.js'

export type ObjectLevel = 'low' | 'normal' | 'high'
export type GuardStrength = 'weak' | 'normal' | 'strong'

/** The values that players choose for one match; public to both players. */
export interface MatchSettings {
  turnLimit: number
  /** Width and height of the square map. */
  mapSize: number
  /** Artifacts on the whole map; an even number. */
  artifacts: number
  obstaclePercent: number
  /** Gold and Wood piles. */
  resourcePiles: ObjectLevel
  /** Camps and neutral groups. */
  guardedObjects: ObjectLevel
  guardStrength: GuardStrength
  movementPerTurn: number
  visionRadius: number
  turnsPerWeek: number
  startingResources: Record<ResourceType, number>
  dailyIncome: Record<ResourceType, number>
}

/**
 * The edited settings only. A pair of resources names just the edited ones, so
 * that two players do not overwrite each other.
 */
export type MatchSettingChanges = Partial<
  Omit<MatchSettings, 'startingResources' | 'dailyIncome'>
> & {
  startingResources?: Partial<MatchSettings['startingResources']>
  dailyIncome?: Partial<MatchSettings['dailyIncome']>
}
