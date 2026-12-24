# Stage 5 — POC Implementation Plan

**Scope:** a two-player mobile turn-based game over LAN, running on two Android phones and a server on a laptop.  
**Status:** implementation plan; balance values marked as configurable remain to be determined before gameplay implementation.  
**Source of decisions:** resolutions from Stages 1–4 and the Stage 5 interview. In case of discrepancies between the plan and earlier documents, the decisions recorded here take precedence: Colyseus/WebSocket for gameplay, 8-directional movement, automatic resolution of objects upon entering a tile, and a resume session in `localStorage`.

## 1. PRD

### Goal and users

The POC should enable two players to play a short match on phones connected to the same LAN. Players execute movement and actions in parallel, and the laptop server validates and resolves each change. The client shows only confirmed state and information visible to the given player.

### POC scope

**Must**

- A single Colyseus lobby/room for a maximum of two players; once both are ready, the match starts automatically.
- An authoritative match state in RAM. Restarting the process ends the current session and does not restore it from disk.
- A random 20 × 20 map with obstacles, resources, camps, items, neutral monsters, and one starting town per player.
- Server-side Fog of War: discovered terrain remains explored, while enemy units are visible only within the current line of sight.
- Heroes: one available hero at the start, a maximum of two active heroes per player, and separate armies. A defeated hero disappears from the board, their army is lost, and their items are dropped. The same hero can be bought back in a town without an army or equipment.
- Units: three types; each army contains at most one consolidated stack of each type. A town has a garrison and configurable weekly growth.
- Economy: Gold and Wood; resources from the map and the town's daily income.
- Parallel, two-step movement: the first tap shows the route, the second approves it. The server executes and validates every step; diagonal movement costs the same as orthogonal movement.
- Automatic resolution of an object upon entering a tile. Camps have a guard, and winning grants the indicated units; neutral monsters award a configurable resource reward.
- Recruitment into the garrison, hero buyback, and exchange of units/items. Items do not affect stats; a hero's inventory is limited to three items.
- Parallel turns ended by the “Ready” button by both players. A new turn renews movement and collects income; unit growth occurs in a configurable weekly cycle.
- Auto-resolve comparing army strength; loss size depends on the advantage. In a draw, both sides suffer losses and remain on their tiles.
- End of the match upon capture of the opponent's town, reaching a configurable turn limit, or loss of reconnect for 60 seconds. At the turn limit, the result is the sum of Gold, Wood, and unit quantities; an equal score is a draw.
- Android Chrome client in portrait orientation; Phaser 3 map with pan/zoom and no auto-centering, bottom hero and town bar, full-screen town panel with tabs, exchange modal, combat result modal, and end-of-match screen.
- Resume a match after refresh or loss of connection through `localStorage` and a random token stored in the server RAM. At the end of the match or after a server restart, the token becomes invalid.

**Out of scope for the POC**

- Accounts, authentication, public matchmaking, multiple concurrent matches, and a persistent database.
- TLS, public deployment, anti-cheat beyond server validation, and a native APK/AAB.
- Tactical turn-based combat, stat bonuses from equipment, advanced graphics, animations, and audio.
- Event history/replay after reconnect; the client receives current state, not a reconstructed history.

### Completion criteria

1. Two phones join the same room; a third device cannot take a place.
2. When both players are ready, exactly one match starts on the same map.
3. An unaccepted or rejected command does not change the client's position, resources, army, or result.
4. Every movement step is validated; the route stops at an object, collision, or combat. A diagonal step consumes one movement point.
5. In a stable LAN, visible changes reach the other client within 1 second.
6. Invisible enemy data does not appear in any state or message sent to the client, including errors.
7. Both sides receive a consistent combat result, and the final result is calculated identically by the server.
8. Reconnecting within 60 seconds restores the current filtered state of the same match; exceeding the limit ends the match in a draw.
9. Exchange, recruitment, hero buyback, and “Ready” are validated by the server; lack of resources or capacity does not cause partial changes.
10. After the match ends, a fresh lobby and fresh map are created; both players must join again and confirm readiness.

### Milestones

| Milestone                    | Scope                                                                                | Completion criterion                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| M0 — Skeleton                | Node.js/TypeScript, Express, Colyseus, Vite, Phaser, Vitest; shared DTO types        | The application starts on the laptop, the client connects over LAN, and domain tests run |
| M1 — Room and session        | One room, two places, readiness, resume token, RAM state                             | Two clients join; a full room is rejected; reconnect restores the correct place          |
| M2 — Map, view, and movement | 20 × 20 generator, 8-directional pathfinding, step-by-step movement, per-player view | Movement and Fog of War meet the criteria without revealing hidden data                  |
| M3 — Economy and town        | Resources, income, garrison, recruitment, heroes, exchanges, items                   | Actions are atomic and validated; hero, army, and inventory limits work                  |
| M4 — Combat and result       | Auto-resolve, camps, neutral monsters, town capture, turn limit, and disconnect      | All paths to victory/draw end the match exactly once                                     |
| M5 — UI and E2E validation   | Lobby, HUD, gestures, panels/modals, reconnect handling; test on two phones          | Completion criteria pass in Android Chrome over LAN                                      |

### Parameters left for configuration

Before gameplay balancing, determine or keep configurable: the number of turns per week and the turn limit, movement points and line of sight, starting resource and garrison values, daily income, unit growth and prices, hero buyback cost, unit-type strength, the loss formula, and the number and rewards of map objects. Map zoom also has configurable limits.

## 2. Core Entities & Storage

### Storage rules

- The full authoritative state, RNG generator, movement queues, idempotency results, and resume tokens exist only in server RAM.
- Domain `Map`, `Set`, and ordinary objects are not serialized directly as Colyseus Schema. The room layer maps a safe view onto Schema/ArraySchema/MapSchema types supported by the installed Colyseus version.
- Do not publish a single, complete `GameState` to the room's shared state. The client receives only a per-player `PlayerView`; synchronization on reconnect conveys the current state, without a separate replay/snapshot event or history.
- The view version and sequence are per player. The authoritative state's global version is not sent to the client.
- `localStorage` stores `sessionId`, `roomId`, and a random `resumeToken`. The token remains valid until the end of the match or process restart; the server retains its binding in RAM. After resume rejection, the client clears stale data and returns to the lobby.

### Domain types

```ts
export type PlayerId = string
export type HeroId = string
export type TownId = string
export type ItemId = string
export type UnitTypeId = string
export type ObjectId = string
export type MatchId = string
export type ResourceType = 'gold' | 'wood'
export type GamePhase = 'lobby' | 'active' | 'combat' | 'ended'

export interface Coord {
  x: number
  y: number
}

export interface UnitStack {
  unitTypeId: UnitTypeId
  count: number
}

export interface Army {
  /** Maximum one stack of each of the three unit types. */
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
  activePath: Coord[] | null
}

export interface Town {
  id: TownId
  ownerId: PlayerId
  position: Coord
  garrison: Army
  weeklyGrowth: Partial<Record<UnitTypeId, number>>
}

export interface Player {
  id: PlayerId
  seat: 0 | 1
  connected: boolean
  ready: boolean
  resources: Record<ResourceType, number>
  heroIds: HeroId[]
  townId: TownId
  exploredCells: Set<string>
}

export type ItemLocation =
  | { kind: 'map'; coord: Coord }
  | { kind: 'hero'; heroId: HeroId }
  | { kind: 'destroyed' }

export interface Item {
  id: ItemId
  typeId: string
  location: ItemLocation
  /** POC: items do not modify stats. */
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

export interface Tile {
  coord: Coord
  terrain: string
  blocked: boolean
  /** Maximum one map object per tile; heroes are indexed separately. */
  objectId?: ObjectId
}

export interface CombatState {
  id: string
  participants: PlayerId[]
  heroIds: HeroId[]
  townId?: TownId
  objectId?: ObjectId
  status: 'resolving'
}

export interface GameState {
  matchId: MatchId
  phase: GamePhase
  turn: number
  week: number
  /** Internal version; never send to the client. */
  stateVersion: number
  mapSeed: number
  rngState: string
  tiles: Tile[][]
  players: Record<PlayerId, Player>
  heroes: Record<HeroId, Hero>
  towns: Record<TownId, Town>
  items: Record<ItemId, Item>
  objects: Record<ObjectId, MapObject>
  heroPositionIndex: Map<string, HeroId>
  pendingCombat: CombatState | null
  nextAcceptedOrder: number
  requestResults: Map<string, CachedCommandResult>
  resumeTokenByPlayer: Map<PlayerId, string>
  disconnectDeadlineByPlayer: Map<PlayerId, number>
}

export interface CachedCommandResult {
  payloadHash: string
  accepted: boolean
  error?: GameErrorCode
}
```

The domain validator ensures that `Army.stacks` contains no duplicate `unitTypeId`, counts are not negative, a hero has no more than three items, and an active hero has a position on the board. The limit of two applies to active heroes; a defeated hero does not occupy a slot and can be bought back when the player has a free slot.

### Client view and local session

```ts
export type VisibilityState = 'unknown' | 'explored' | 'visible'

export interface TileView {
  coord: Coord
  visibility: VisibilityState
  terrain?: string
  blocked?: boolean
  visibleObject?: MapObject
}

export interface EnemyHeroView {
  id: HeroId
  position: Coord
  army: Army
}

export interface PlayerView {
  matchId: MatchId
  phase: GamePhase
  turn: number
  week: number
  /** Monotonic view version for this player only. */
  viewVersion: number
  tiles: TileView[]
  ownPlayer: {
    id: PlayerId
    ready: boolean
    resources: Record<ResourceType, number>
    heroes: Hero[]
    town: Town
  }
  visibleEnemies: Array<{
    playerId: PlayerId
    heroes: EnemyHeroView[]
    town?: Town
  }>
  result?: MatchResult
}

export interface MatchResult {
  winnerId: PlayerId | null
  reason: 'town' | 'turn_limit' | 'disconnect' | 'draw'
  scoreByPlayer?: Record<PlayerId, number>
}

export interface LocalSession {
  sessionId: string
  roomId: string
  resumeToken: string
}
```

`unknown` cannot contain terrain, objects, or enemy data. `explored` contains only memorized terrain; the enemy's current position is sent only within the line of sight. Visibility is calculated using Chebyshev geometry around the player's own heroes; the radius remains a balance parameter. A player's hero and town may occupy the same town tile; the town itself does not count as occupying the tile for the hero.

### States and cases to resolve

- The camp/neutral army and reward model is configurable; detailed loss and reward values are not fixed.
- Buying back a hero requires a free town slot and fewer than two active heroes.
- Inventory is limited to three items; if the inventory is full, the item remains on the map.
- Dropping inventory on a combat tile may conflict with the rule of one object per tile. Choosing a neighboring tile or losing the item requires a decision before implementation.
- Resolution of Round 9 was cancelled; the initial garrison composition is configurable, and economic values remain TBD.

## 3. API & DTOs

### Transport and synchronization

- Express serves the static client and a technical health endpoint. Gameplay commands and updates operate through Colyseus/WebSocket; there is no REST command endpoint.
- A single room instance accommodates two players; the lobby and match use the same room. A new match requires a fresh join and renewed readiness from both players.
- A new client joins without a token; resumption provides `resumeToken` in the join options together with `roomId`. The token is random, validated server-side, and is not authentication for public deployment.
- State synchronized through Colyseus is filtered individually for each client. Do not send a shared, unfiltered `GameState`. On reconnect, the client receives the current filtered state without replaying events or using a separate `state.snapshot` message type.
- Commands have a `requestId` and a view version on which the client based its action. The server executes mutations in acceptance order, validates them against the current state, and guarantees idempotency through a RAM cache.
- There is no separate positive ACK. Rejection sends `command.rejected`; acceptance is confirmed by a filtered state change (including movement/readiness state). Every accepted command must change state visible to its sender.

### Client → server

```ts
export interface ClientCommandEnvelope {
  requestId: string
  expectedViewVersion: number
  command: ClientCommand
}

export type ClientCommand =
  | { type: 'lobby.ready'; ready: boolean }
  | { type: 'turn.ready' }
  | { type: 'hero.move'; heroId: HeroId; path: Coord[] }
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
  | { type: 'hero.buyBack'; townId: TownId; heroId: HeroId }

export type ArmyEndpoint =
  { kind: 'hero'; heroId: HeroId } | { kind: 'townGarrison'; townId: TownId }

export interface UnitTransfer {
  unitTypeId: UnitTypeId
  count: number
}

export interface ItemTransfer {
  itemId: ItemId
  direction: 'sourceToTarget' | 'targetToSource'
}
```

Resource/item objects and entering a camp or neutral tile do not require a separate interaction command: the server automatically resolves them upon entering the tile. Movement stops at an object or combat; continuing a route after combat requires a new movement command. Exchange is sent as one atomic command after the local `+`/`-` setup and confirmation of the form.

### Server → client

```ts
export type ServerMessage =
  CommandRejectedMessage | CombatResolvedMessage | MatchEndedMessage

export interface CommandRejectedMessage {
  type: 'command.rejected'
  requestId: string
  error: GameError
}

export interface GameError {
  code: GameErrorCode
  message: string
  requestId: string
  currentViewVersion?: number
}

export type GameErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_PATH'
  | 'MATCH_NOT_FOUND'
  | 'PLAYER_NOT_FOUND'
  | 'MATCH_FULL'
  | 'STALE_STATE'
  | 'PLAYER_READY'
  | 'INVALID_PHASE'
  | 'REQUEST_ID_REUSED'
  | 'INSUFFICIENT_MOVEMENT'
  | 'ILLEGAL_ACTION'
  | 'INSUFFICIENT_RESOURCES'
  | 'HERO_LIMIT'
  | 'TOWN_OCCUPIED'
  | 'INVENTORY_FULL'
  | 'INTERNAL_ERROR'

export interface CombatResolvedMessage {
  type: 'combat.resolved'
  combatId: string
  outcome: 'win' | 'loss' | 'draw'
  winnerId: PlayerId | null
  ownLosses: UnitStack[]
  enemyLosses?: UnitStack[]
  continuation: 'stopped'
}

export interface MatchEndedMessage {
  type: 'match.ended'
  result: MatchResult
}
```

Combat and match-end messages are delivered privately in a safe projection for the recipient. They must not reveal enemy data outside the player's visibility. On `STALE_STATE`, the server rejects the command without effect and synchronizes the current view; it does not place the full state in the error. The same `requestId` with the same payload does not reapply the effect; using it with a different payload produces `REQUEST_ID_REUSED`.

### Minimal room contract

```ts
export interface JoinOptions {
  resumeToken?: string
}

export interface PublicRoomState {
  /** Safe metadata for both players; no hidden map or opponent state. */
  phase: GamePhase
  playerCount: number
}

export interface ClientSynchronizedState {
  public: PublicRoomState
  /** Projection synchronized only with the client to which it applies. */
  playerView: PlayerView
}
```

`ClientSynchronizedState` is a contract for the recipient's view, not one shared room payload. The Schema version must filter `playerView` per client, and the shared state may contain only safe metadata. Command and state field names constitute the application contract independently of the specific `@colyseus/schema` version; serialize and test the payload for both players, not only the UI rendering.

## 4. UI Plan

### Screen tree

```text
Application
├── LobbyScreen
│   ├── ConnectionBanner
│   ├── PlayerSeats
│   └── ReadyButton
└── GameScreen
    ├── MapViewport (Phaser, portrait)
    │   ├── FogLayer
    │   ├── TileAndObjectLayer
    │   ├── HeroAndTownLayer
    │   └── RoutePreviewLayer
    ├── TopHUD
    │   ├── ResourceCounters
    │   ├── TurnAndWeek
    │   └── ConnectionBanner
    ├── BottomHUD
    │   ├── HeroSlots (max. 2)
    │   ├── TownShortcut
    │   └── ReadyButton
    └── Overlays
        ├── SelectionPanel
        ├── TownScreen (full screen; tabs)
        ├── ExchangeModal
        ├── CombatResultModal
        └── MatchEndScreen
```

### View states

- **Connecting / lobby:** connection status, available places, readiness; the match does not start before both players are ready.
- **Active turn:** map, resources, turn/week, selected hero/town, remaining movement points, readiness, and active routes.
- **Movement preview:** local route and available range; no authoritative UI mutation. Approval occurs on the second tap.
- **Movement in progress:** server-confirmed position animation; taps do not change the authoritative position.
- **Exchange / town:** local form changes until approval; closing/canceling does not send a transfer.
- **Combat:** blocking result modal with a close button; after closing, the map becomes interactive again and the participant's route remains stopped.
- **Reconnect:** non-blocking banner with a reconnection attempt and a waiting indicator. The client does not send commands without an active connection. After 60 seconds, it shows the disconnect result and a new lobby.
- **Match end:** winner/draw, reason, and result; “Return to lobby” button. A new match requires both players to join again and confirm readiness.

### Gestures and map behavior

- Portrait orientation; drag pans the map and pinch changes zoom. Zoom limits are UI parameters.
- The camera does not automatically center on the hero, town, or selection.
- Tapping a player's own hero or town selects the object and shows details; selection also works from the bottom bar.
- With a hero selected, the first tap on a valid empty tile shows the route and the next tap approves it. Changing the target replaces the local preview. The preview itself consumes no movement.
- Entering an object triggers server-side resolution. The UI presents only the confirmed result; an item at full inventory remains on the map.
- Opponent movement is displayed only when their hero is within the current line of sight. Previously discovered tiles retain terrain but not an outdated enemy position.

### Panels and modals

- **HUD:** Gold, Wood, turn/week number, connection status, readiness status, “Ready” button, shortcuts for up to two heroes and the town.
- **Town panel:** full screen with Garrison, Recruitment, and Heroes tabs; resources are visible in every tab. Recruitment goes to the garrison.
- **Exchange modal:** source and target, unit stacks and items, `+`/`-` controls, local preview of changes, “Approve” and “Cancel” buttons. Approval sends one `army.exchange`.
- **Combat modal:** winner/draw, losses, and a brief result; blocks map interaction until explicitly closed. Details are visible only within the permissions of `PlayerView`.
- **Match-end screen:** winner or draw, reason (town, turn limit, disconnect), numeric result, and return to lobby.

### Error and pending states

- A rejected command shows a concise message with `GameError.code`; it does not display the change as accepted.
- While waiting for a state change, an accepted command may be marked pending; after an error, the client removes pending status and shows a message.
- When the view version is stale, the client replaces the local view with the latest server synchronization and does not retry the command automatically.
- All mutating controls are disabled after WebSocket loss, even if the map remains visible beneath the banner.
