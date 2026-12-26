import type { Coord } from '../common/entities.js'
import type { BattleAction } from '../common/battle.js'
import type {
  BuildingId,
  HeroId,
  ItemId,
  TownId,
  UnitTypeId,
} from '../common/ids.js'

export interface ClientCommandEnvelope {
  requestId: string
  /** The viewVersion on which the client acted; 0 before a match starts. */
  expectedViewVersion: number
  command: ClientCommand
}

export type ClientCommand =
  | { type: 'lobby.ready'; ready: boolean }
  | { type: 'turn.ready' }
  | { type: 'match.surrender' }
  /** The path starts with the first step, not with the current position. */
  | { type: 'hero.move'; heroId: HeroId; path: Coord[] }
  /**
   * Asks for the cheapest known route to a discovered tile. Changes no state; the
   * answer is a `route.preview` message to the requester only.
   */
  | { type: 'hero.previewRoute'; heroId: HeroId; target: Coord }
  | {
      type: 'army.exchange'
      source: ArmyEndpoint
      target: ArmyEndpoint
      units: UnitTransfer[]
      items: ItemTransfer[]
    }
  | {
      type: 'town.recruit'
      townId: TownId
      unitTypeId: UnitTypeId
      count: number
    }
  /** Buys the next level of a building; one purchase for each town and day. */
  | { type: 'town.build'; townId: TownId; buildingId: BuildingId }
  | { type: 'hero.buyBack'; townId: TownId; heroId: HeroId }
  /** Spends level points for good; allowed also after `turn.ready`. */
  | {
      type: 'hero.assignPoints'
      heroId: HeroId
      damage: number
      defense: number
    }
  | {
      type: 'battle.act'
      battleId: string
      stackId: string
      action: BattleAction
    }

export type ArmyEndpoint =
  { kind: 'hero'; heroId: HeroId } | { kind: 'townGarrison'; townId: TownId }

export type TransferDirection = 'sourceToTarget' | 'targetToSource'

export interface UnitTransfer {
  unitTypeId: UnitTypeId
  count: number
  direction: TransferDirection
}

export interface ItemTransfer {
  itemId: ItemId
  direction: TransferDirection
}
