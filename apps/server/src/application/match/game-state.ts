import type {
  Coord,
  Hero,
  HeroId,
  ItemId,
  MatchId,
  MatchResult,
  OwnTown,
  PlayerId,
  SeatIndex,
  TownId,
} from '@heroes/shared'
import type { Resources } from '../../modules/economy/index.js'
import type { TurnState } from '../../modules/turns/index.js'
import type { Battle } from '../../modules/battle/index.js'
import type { CellSet, World } from '../../modules/world/index.js'

/** What a battle fights for: a hero, or the garrison of a town. */
export type BattleTarget =
  { kind: 'hero'; heroId: HeroId } | { kind: 'town'; townId: TownId }

/** An attack that waits until the running battle has ended. */
export interface WaitingBattle {
  id: string
  /** Kept apart from the hero, so a drop can still reach the player. */
  attackerPlayerId: PlayerId
  attackerHeroId: HeroId
  target: BattleTarget
}

export interface MatchPlayer {
  id: PlayerId
  seat: SeatIndex
  resources: Resources
  heroIds: readonly HeroId[]
  townId: TownId
  explored: CellSet
}

/**
 * The complete authoritative state. It must never reach a client: only
 * `PlayerView` projections do.
 *
 * It is never mutated. A command produces a new state or a violation, so a
 * rejected command cannot leave a partial change behind.
 */
export interface GameState {
  matchId: MatchId
  phase: 'active' | 'ended'
  mapSeed: number
  rngState: string
  world: World
  turns: TurnState
  players: Readonly<Record<PlayerId, MatchPlayer>>
  heroes: Readonly<Record<HeroId, Hero>>
  towns: Readonly<Record<TownId, OwnTown>>
  /** An item is on the map or in an inventory; otherwise it was destroyed. */
  items: Readonly<Record<ItemId, { id: ItemId; typeId: string }>>
  /** Heroes with an active route, in the order the routes were accepted. */
  routeOrder: readonly HeroId[]
  /** The tiles each hero has left this turn, oldest first. Never sent. */
  trails: Readonly<Record<HeroId, readonly Coord[]>>
  /** The running battle, if any; it locks the turn and its heroes. */
  battle: Battle | null
  /** Attacks waiting for the running battle, in attack order. */
  battleQueue: readonly WaitingBattle[]
  /** Set exactly once, together with phase `ended`. */
  result: MatchResult | null
}
