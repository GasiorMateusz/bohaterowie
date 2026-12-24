import type { ResourceType, UnitTypeId } from '@heroes/shared'

interface Range {
  minimum: number
  maximum: number
}

export interface MapRules {
  size: number
  obstaclePercent: number
  townCornerSize: number
  maxSeeds: number
  goldPiles: { count: number; amount: Range }
  woodPiles: { count: number; amount: Range }
  camps: {
    count: number
    guardStrength: Range
    rewards: readonly Readonly<Record<UnitTypeId, number>>[]
  }
  neutralGroups: {
    count: number
    strength: Range
    reward: Readonly<Record<ResourceType, number>>
  }
  items: { count: number }
}
