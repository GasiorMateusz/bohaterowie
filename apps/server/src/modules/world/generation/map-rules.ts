import type { ObjectLevel, ResourceType, UnitTypeId } from '@heroes/shared'
import type { BiomeId, ZoneId } from '../model.js'

interface Range {
  minimum: number
  maximum: number
}

/** The generation values of the balance configuration (`balance.map`). */
export interface MapRules {
  size: number
  /** Barriers and inner obstacles, as a percentage of the map. */
  obstaclePercent: number
  townCornerSize: number
  maxSeeds: number
  /** How many of the layout's objects every zone holds. */
  objectLevels: { resourcePiles: ObjectLevel; guardedObjects: ObjectLevel }
  /** Artifacts on the whole map, shared equally by the two neutral zones. */
  artifacts: number
  biomes: Readonly<Record<BiomeId, { movementCost: number }>>
  passageMovementCost: number
  zones: Readonly<
    Record<
      ZoneId,
      {
        relativeSize: number
        biome: BiomeId
        neutralGroupStrength: Range
      }
    >
  >
  passageGuardStrength: Range
  goldPiles: { amount: Range }
  woodPiles: { amount: Range }
  camps: {
    guardStrength: Range
    rewards: readonly Readonly<Record<UnitTypeId, number>>[]
  }
  neutralGroups: {
    reward: Readonly<Record<ResourceType, number>>
  }
}
