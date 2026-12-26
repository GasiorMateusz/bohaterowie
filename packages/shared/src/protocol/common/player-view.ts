import type { ItemId } from './ids.js'
import type {
  Army,
  Coord,
  GamePhase,
  Hero,
  MapObject,
  MatchResult,
  OwnTown,
  Town,
} from './entities.js'
import type { BattleView } from './battle.js'
import type { HeroId, MatchId, PlayerId, ResourceType } from './ids.js'

export type VisibilityState = 'unknown' | 'explored' | 'visible'

export interface TileView {
  coord: Coord
  visibility: VisibilityState
  /** For discovered tiles: the biome id of a zone tile. */
  terrain?: string
  blocked?: boolean
  /** Present only for discovered passable tiles: the points that entering costs. */
  movementCost?: number
  visibleObject?: MapObject
}

export interface EnemyHeroView {
  id: HeroId
  position: Coord
  army: Army
}

export interface OwnPlayerView {
  id: PlayerId
  ready: boolean
  resources: Record<ResourceType, number>
  heroes: Hero[]
  town: OwnTown
  /** The catalogue type of every artifact that own heroes wear or carry. */
  artifacts: Record<ItemId, string>
}

export interface VisibleEnemyView {
  playerId: PlayerId
  heroes: EnemyHeroView[]
  town?: Town
}

export interface PlayerView {
  matchId: MatchId
  phase: GamePhase
  turn: number
  week: number
  /** Monotonic view version for this player only. */
  viewVersion: number
  /** Row by row: the tile at (x, y) has index y * width + x. */
  tiles: TileView[]
  ownPlayer: OwnPlayerView
  visibleEnemies: VisibleEnemyView[]
  /** Present only while this player takes part in an active battle. */
  battle?: BattleView
  result?: MatchResult
}
