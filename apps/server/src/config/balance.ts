import type {
  ArtifactType,
  ObjectLevel,
  ResourceType,
  UnitTypeId,
} from '@heroes/shared'
import type { BiomeId, ZoneId } from '../modules/world/index.js'

export type ResourceAmounts = Record<ResourceType, number>
export type UnitAmounts = Record<UnitTypeId, number>

export interface IntegerRange {
  minimum: number
  maximum: number
}

interface UnitBattleCommon {
  /** Initiative level 0..5; higher acts first. */
  initiative: number
  health: number
  damageStrength: number
  defense: number
  speed: number
}

export type UnitBattleBalance =
  | (UnitBattleCommon & { attackType: 'melee' })
  | (UnitBattleCommon & { attackType: 'ranged'; range: number })

export interface UnitBalance {
  strength: number
  cost: ResourceAmounts
  /** Tactical battle values. Proposals awaiting owner approval (plan.md decision 1). */
  battle: UnitBattleBalance
}

/** One list entry for each level of a building, from level 1 up. */
export interface BuildingsBalance {
  /** `dailyGold` is the total at that level, not an addition. */
  townhall: { cost: ResourceAmounts; dailyGold: number }[]
  units: Record<UnitTypeId, { cost: ResourceAmounts; weeklyGrowth: number }[]>
}

export interface BattleBalance {
  battlefieldSize: number
  obstaclePercent: number
  defendBonus: number
  missPercent: number
  criticalPercent: number
  criticalDamagePercent: number
  roundLimit: number
  maxGenerationAttempts: number
}

export interface HeroBalance {
  /** Level n needs levelStep * n * (n - 1) / 2 experience in total. */
  levelStep: number
  maxLevel: number
  pointsPerLevel: number
  /** Experience per hit point lost in a fight, in percent. */
  winPercent: number
  drawPercent: number
  retreatPercent: number
  /** Army strength per assigned point in formula fights. */
  formulaBonusPercent: number
  retreatMovement: number
  /** Extra draws when a random retreat direction allows no step. */
  retreatRerolls: number
  /** Extra lost hit points per strength of a defeated neutral or camp guard. */
  guardHealthPerStrength: number
}

export interface UnitLevel {
  /** Total experience per unit that reaches this level. */
  experience: number
  /** Boosts of this level in total, not on top of the level below. */
  damage: number
  defense: number
  speed: number
}

export interface UnitExperienceBalance {
  /** Level 1 first. */
  levels: UnitLevel[]
  /** Stack strength per level in formula fights. */
  formulaStrengthPercent: number
}

export interface ZoneBalance {
  /** Target share of the zone area, relative to the other zones. */
  relativeSize: number
  biome: BiomeId
  /** Strength range of the neutral groups that stand in this zone. */
  neutralGroupStrength: IntegerRange
}

export interface MapBalance {
  size: number
  /** Barriers and inner obstacles together, as a share of the map. */
  obstaclePercent: number
  /** Side of the square in each of two opposite corners that holds a town. */
  townCornerSize: number
  /** Seeds tried before map generation fails with an explicit error. */
  maxSeeds: number
  /** Low keeps at most one of each object in a zone; high doubles the counts. */
  objectLevels: { resourcePiles: ObjectLevel; guardedObjects: ObjectLevel }
  biomes: Record<BiomeId, { movementCost: number }>
  passageMovementCost: number
  zones: Record<ZoneId, ZoneBalance>
  /** One strength is drawn per map and used by every passage. */
  passageGuardStrength: IntegerRange
  goldPiles: { amount: IntegerRange }
  woodPiles: { amount: IntegerRange }
  camps: {
    guardStrength: IntegerRange
    /** Each camp offers one of these. */
    rewards: UnitAmounts[]
  }
  neutralGroups: {
    reward: ResourceAmounts
  }
  artifacts: {
    /** Level-1 artifacts; both start zones get the same ones. */
    perStartZone: number
    /** Level-2 artifacts. */
    perNeutralZone: number
    /** Chance that a neutral-zone camp gives a level-3 artifact, not units. */
    campPercent: number
  }
}

export interface BalanceConfig {
  turnLimit: number
  turnsPerWeek: number
  movementPerTurn: number
  stepIntervalMs: number
  visionRadius: number
  reconnectWindowMs: number
  startingResources: ResourceAmounts
  dailyIncome: ResourceAmounts
  units: Record<UnitTypeId, UnitBalance>
  startingHeroArmy: UnitAmounts
  startingGarrison: UnitAmounts
  /** Weeks of growth that the recruit pool holds at most. */
  recruitPoolWeeks: { maximum: number }
  /** Approved values: specs/004-town-buildings/spec.md. */
  buildings: BuildingsBalance
  heroPrice: ResourceAmounts
  activeHeroLimit: number
  /** Carried artifacts; worn ones do not count. */
  inventoryLimit: number
  /** Approved values: section 1.6 of docs/08_execution_plan.md. */
  artifacts: Record<string, ArtifactType>
  combat: { winnerLossPercent: number; drawLossPercent: number }
  /** Battle values for player fights. Proposals awaiting owner approval. */
  battle: BattleBalance
  /** Approved values: section 1.5 of docs/08_execution_plan.md. */
  heroes: HeroBalance
  /** Approved values: section 1.8 of docs/08_execution_plan.md. */
  unitExperience: UnitExperienceBalance
  map: MapBalance
}

/** Approved values: section 1.2 of docs/08_execution_plan.md. */
export const defaultBalance: BalanceConfig = {
  turnLimit: 15,
  turnsPerWeek: 5,
  movementPerTurn: 8,
  stepIntervalMs: 250,
  visionRadius: 4,
  reconnectWindowMs: 60_000,
  startingResources: { gold: 20, wood: 10 },
  dailyIncome: { gold: 5, wood: 2 },
  units: {
    militia: {
      strength: 1,
      cost: { gold: 2, wood: 0 },
      battle: {
        attackType: 'melee',
        initiative: 1,
        health: 10,
        damageStrength: 2,
        defense: 1,
        speed: 3,
      },
    },
    archer: {
      strength: 2,
      cost: { gold: 4, wood: 1 },
      battle: {
        attackType: 'ranged',
        initiative: 2,
        health: 8,
        damageStrength: 3,
        defense: 1,
        speed: 2,
        range: 4,
      },
    },
    knight: {
      strength: 5,
      cost: { gold: 10, wood: 2 },
      battle: {
        attackType: 'melee',
        initiative: 4,
        health: 30,
        damageStrength: 8,
        defense: 4,
        speed: 4,
      },
    },
  },
  startingHeroArmy: { militia: 10, archer: 3 },
  startingGarrison: { militia: 5, archer: 2 },
  recruitPoolWeeks: { maximum: 2 },
  buildings: {
    townhall: [
      { cost: { gold: 5, wood: 0 }, dailyGold: 1 },
      { cost: { gold: 7, wood: 0 }, dailyGold: 2 },
      { cost: { gold: 9, wood: 0 }, dailyGold: 3 },
    ],
    units: {
      militia: [
        { cost: { gold: 6, wood: 3 }, weeklyGrowth: 8 },
        { cost: { gold: 10, wood: 5 }, weeklyGrowth: 12 },
      ],
      archer: [
        { cost: { gold: 8, wood: 5 }, weeklyGrowth: 5 },
        { cost: { gold: 12, wood: 8 }, weeklyGrowth: 8 },
      ],
      knight: [
        { cost: { gold: 14, wood: 8 }, weeklyGrowth: 2 },
        { cost: { gold: 20, wood: 12 }, weeklyGrowth: 3 },
      ],
    },
  },
  heroPrice: { gold: 15, wood: 0 },
  activeHeroLimit: 2,
  inventoryLimit: 6,
  artifacts: {
    'leather-cap': {
      name: 'Leather Cap',
      slot: 'helmet',
      level: 1,
      modifiers: { defense: 1 },
    },
    'horned-helm': {
      name: 'Horned Helm',
      slot: 'helmet',
      level: 2,
      modifiers: { damage: 2, defense: -1 },
    },
    'crown-of-command': {
      name: 'Crown of Command',
      slot: 'helmet',
      level: 3,
      modifiers: { damage: 2, defense: 2, initiative: 1 },
    },
    'padded-vest': {
      name: 'Padded Vest',
      slot: 'chestplate',
      level: 1,
      modifiers: { health: 2 },
    },
    'iron-cuirass': {
      name: 'Iron Cuirass',
      slot: 'chestplate',
      level: 2,
      modifiers: { defense: 2, speed: -1 },
    },
    'dragon-cuirass': {
      name: 'Dragon Cuirass',
      slot: 'chestplate',
      level: 3,
      modifiers: { defense: 3, health: 5 },
    },
    'scout-breeches': {
      name: 'Scout Breeches',
      slot: 'trousers',
      level: 1,
      modifiers: { initiative: 1 },
    },
    'chain-leggings': {
      name: 'Chain Leggings',
      slot: 'trousers',
      level: 2,
      modifiers: { health: 4, initiative: -1 },
    },
    'giants-greaves': {
      name: "Giant's Greaves",
      slot: 'trousers',
      level: 3,
      modifiers: { health: 8, damage: 1 },
    },
    'worn-boots': {
      name: 'Worn Boots',
      slot: 'boots',
      level: 1,
      modifiers: { movement: 1 },
    },
    striders: {
      name: 'Striders',
      slot: 'boots',
      level: 2,
      modifiers: { movement: 2, defense: -1 },
    },
    'winged-boots': {
      name: 'Winged Boots',
      slot: 'boots',
      level: 3,
      modifiers: { movement: 3, speed: 1 },
    },
    'wooden-shield': {
      name: 'Wooden Shield',
      slot: 'leftArm',
      level: 1,
      modifiers: { defense: 1 },
    },
    'tower-shield': {
      name: 'Tower Shield',
      slot: 'leftArm',
      level: 2,
      modifiers: { defense: 3, damage: -1 },
    },
    aegis: {
      name: 'Aegis',
      slot: 'leftArm',
      level: 3,
      modifiers: { defense: 3, health: 3 },
    },
    'short-sword': {
      name: 'Short Sword',
      slot: 'rightArm',
      level: 1,
      modifiers: { damage: 1 },
    },
    'battle-axe': {
      name: 'Battle Axe',
      slot: 'rightArm',
      level: 2,
      modifiers: { damage: 3, defense: -1 },
    },
    sunblade: {
      name: 'Sunblade',
      slot: 'rightArm',
      level: 3,
      modifiers: { damage: 3, speed: 1 },
    },
  },
  combat: { winnerLossPercent: 80, drawLossPercent: 50 },
  battle: {
    battlefieldSize: 8,
    obstaclePercent: 15,
    defendBonus: 1,
    missPercent: 10,
    criticalPercent: 10,
    criticalDamagePercent: 150,
    roundLimit: 30,
    maxGenerationAttempts: 50,
  },
  heroes: {
    levelStep: 50,
    maxLevel: 200,
    pointsPerLevel: 2,
    winPercent: 120,
    drawPercent: 100,
    retreatPercent: 80,
    formulaBonusPercent: 2,
    retreatMovement: 4,
    retreatRerolls: 3,
    guardHealthPerStrength: 10,
  },
  unitExperience: {
    levels: [
      { experience: 15, damage: 0, defense: 1, speed: 0 },
      { experience: 45, damage: 1, defense: 1, speed: 0 },
      { experience: 105, damage: 2, defense: 1, speed: 1 },
    ],
    formulaStrengthPercent: 10,
  },
  map: {
    size: 20,
    obstaclePercent: 30,
    townCornerSize: 5,
    maxSeeds: 100,
    objectLevels: { resourcePiles: 'normal', guardedObjects: 'normal' },
    biomes: {
      grassland: { movementCost: 1 },
      forest: { movementCost: 1 },
      swamp: { movementCost: 2 },
    },
    passageMovementCost: 1,
    zones: {
      'start-a': {
        relativeSize: 1,
        biome: 'grassland',
        neutralGroupStrength: { minimum: 8, maximum: 12 },
      },
      'neutral-1': {
        relativeSize: 1,
        biome: 'forest',
        neutralGroupStrength: { minimum: 12, maximum: 20 },
      },
      'start-b': {
        relativeSize: 1,
        biome: 'grassland',
        neutralGroupStrength: { minimum: 8, maximum: 12 },
      },
      'neutral-2': {
        relativeSize: 1,
        biome: 'swamp',
        neutralGroupStrength: { minimum: 12, maximum: 20 },
      },
    },
    passageGuardStrength: { minimum: 22, maximum: 28 },
    goldPiles: { amount: { minimum: 5, maximum: 10 } },
    woodPiles: { amount: { minimum: 3, maximum: 6 } },
    camps: {
      guardStrength: { minimum: 6, maximum: 10 },
      rewards: [{ militia: 5 }, { archer: 3 }],
    },
    neutralGroups: {
      reward: { gold: 8, wood: 4 },
    },
    artifacts: { perStartZone: 2, perNeutralZone: 4, campPercent: 50 },
  },
}
