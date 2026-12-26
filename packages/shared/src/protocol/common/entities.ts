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

export interface Coord {
  x: number
  y: number
}

export interface UnitStack {
  unitTypeId: UnitTypeId
  count: number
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
  | { kind: 'camp'; guard: Army; reward: Army; cleared: boolean }
  | { kind: 'item'; itemId: ItemId }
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
