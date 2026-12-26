import type {
  BuildingId,
  HeroId,
  ItemId,
  PlayerId,
  ResourceType,
  TownId,
  UnitTypeId,
} from './ids.js'

/** Combat resolves within one server step, so it is not a phase. */
export type GamePhase = 'lobby' | 'active' | 'ended'

export type SeatIndex = 0 | 1

export type ArtifactSlot =
  'helmet' | 'chestplate' | 'trousers' | 'boots' | 'leftArm' | 'rightArm'

export type ArtifactStat =
  'damage' | 'defense' | 'health' | 'speed' | 'initiative' | 'movement'

export interface ArtifactType {
  name: string
  slot: ArtifactSlot
  level: 1 | 2 | 3
  modifiers: Partial<Record<ArtifactStat, number>>
}

export interface Coord {
  x: number
  y: number
}

export interface UnitStack {
  unitTypeId: UnitTypeId
  count: number
  /** Total of the stack; absent means 0, and 0 is never stored. */
  experience?: number
  /** Only in the owner's view, never stored. */
  level?: number
  /** Per unit, only in the owner's view; null at the highest level. */
  experienceToNext?: number | null
}

export interface Army {
  /** At most one stack of each unit type; no empty stacks. */
  stacks: UnitStack[]
}

export type HeroStatus = 'active' | 'defeated' | 'available'

export interface Hero {
  id: HeroId
  ownerId: PlayerId
  status: HeroStatus
  position: Coord | null
  movementRemaining: number
  army: Army
  inventory: ItemId[]
  /** Worn artifacts by slot; a worn id is not also in the inventory. */
  equipment: Partial<Record<ArtifactSlot, ItemId>>
  /** Steps that remain; never includes the current position. */
  activePath: Coord[] | null
  /** Only grows; a defeated hero loses it. */
  experience: number
  level: number
  /** Level points that are not assigned yet. */
  statPoints: number
  damageBonus: number
  defenseBonus: number
}

export interface Town {
  id: TownId
  ownerId: PlayerId
  position: Coord
  garrison: Army
  /** Level of each building; 0 means not bought. */
  buildings: Partial<Record<BuildingId, number>>
  /** 0 for a unit until its building is bought. */
  weeklyGrowth: Partial<Record<UnitTypeId, number>>
  /** Units that can be bought; holds at most two weeks of growth. */
  availableRecruits: Partial<Record<UnitTypeId, number>>
}

/** What only the owner of a town knows about it. */
export interface OwnTown extends Town {
  builtToday: boolean
}

export type MapObject =
  | {
      kind: 'resource'
      resource: ResourceType
      amount: number
      collected: boolean
    }
  | {
      kind: 'camp'
      guard: Army
      reward: Army
      cleared: boolean
      /** The artifact that the camp gives instead of units; `reward` is empty. */
      artifactId?: ItemId
      /** Set in player views only. */
      artifactType?: string
    }
  /** `artifactType` is set in player views only. */
  | { kind: 'item'; itemId: ItemId; artifactType?: string }
  | {
      kind: 'neutral'
      army: Army
      reward: Partial<Record<ResourceType, number>>
      defeated: boolean
    }
  | { kind: 'town'; townId: TownId }

export interface MatchResult {
  winnerId: PlayerId | null
  /** The cause of the ending; a null winnerId means a draw. */
  reason: 'town' | 'turn_limit' | 'disconnect' | 'surrender'
  scoreByPlayer?: Record<PlayerId, number>
}
