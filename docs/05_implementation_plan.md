# Stage 5 — POC Implementation Plan

**Scope:** a two-player mobile turn-based game over LAN, running on two Android phones and a server on a laptop.  
**Status:** approved implementation plan. Balance values are in section 1.2 of `08_execution_plan.md`.  
**Source of decisions:** the Stage 5 interview and the decisions approved in section 1 of `08_execution_plan.md`, cited here as D1–D18.

## 1. PRD

### Goal and users

The POC should enable two players to play a short match on phones connected to the same LAN. Players execute movement and actions in parallel, and the laptop server validates and resolves each change. The client shows only confirmed state and information visible to the given player.

### POC scope

**Must**

- A single Colyseus lobby/room for a maximum of two players; once both are ready, the match starts automatically.
- An authoritative match state in RAM. Restarting the process ends the current session and does not restore it from disk.
- A random map (20 × 20 by default) with obstacles, resources, camps, artifacts, neutral monsters, and one starting town per player.
- A Settings tab in the lobby, where either player chooses the map and pacing values of the next match (section 1.6 of `08_execution_plan.md`). Both players see the same values; any change withdraws their readiness.
- Server-side Fog of War: discovered terrain remains explored, while enemy units are visible only within the current line of sight.
- Heroes: each player starts with one active hero and one that can be hired in town; each hero has a separate army. At most two heroes are active. A defeated hero disappears from the board, their army is lost, and their items are dropped. They can be bought back for the same price as the first hire. Hired and bought-back heroes arrive without an army or equipment (D2).
- Units: three types; each army contains at most one consolidated stack of each type. A town has a garrison and a pool of recruits that grows weekly (D1). Buildings give each unit type its growth, and a Townhall adds daily Gold.
- Economy: Gold and Wood; resources from the map and the town's daily income.
- Parallel, two-step movement: the first tap shows the route, the second approves it. The server executes and validates every step; a step costs the movement cost of the tile it enters, diagonal steps included (grassland and forest 1, swamp 2). The server prices the route and sends it back for the first tap; the second tap approves it. A route may cross undiscovered tiles (D4).
- Automatic resolution of an object upon entering a tile. Camps have a guard, and winning grants the indicated units; neutral monsters award a configurable resource reward.
- Paid recruitment from the pool into the garrison, hero hiring and buyback, and exchange of units/items. Items are artifacts that change stats while worn: six slots, three levels, and an inventory of six (section 1.7 of `08_execution_plan.md`).
- Parallel turns ended by the “Ready” button by both players. A new turn renews movement and collects income; the recruit pool grows in a configurable weekly cycle.
- Auto-resolve comparing army strength; loss size depends on the advantage. In a draw, both sides suffer losses and remain on their tiles. The formula is in section 1.2 of `08_execution_plan.md`.
- End of the match upon capture of the opponent's town, reaching a configurable turn limit, or loss of reconnect for 60 seconds. At the turn limit, the result is the sum of Gold, Wood, and unit quantities; an equal score is a draw.
- Android Chrome client in portrait orientation; Phaser 3 map with pan/zoom and no auto-centering, bottom hero and town bar, full-screen town panel with tabs, exchange modal, combat result modal, and end-of-match screen.
- Resume a match after refresh or loss of connection through `localStorage` and a random token stored in the server RAM. At the end of the match or after a server restart, the token becomes invalid.

**Out of scope for the POC**

- Accounts, authentication, public matchmaking, multiple concurrent matches, and a persistent database.
- TLS, public deployment, anti-cheat beyond server validation, and a native APK/AAB.
- Stat bonuses from equipment, advanced graphics, animations, and audio.
- Event history/replay after reconnect; the client receives current state, not a reconstructed history.

### Completion criteria

1. Two phones join the same room; a third device cannot take a place.
2. When both players are ready, exactly one match starts on the same map.
3. An unaccepted or rejected command does not change the client's position, resources, army, or result.
4. Every movement step is validated; the route stops at an object, collision, or combat. A step consumes the movement cost of the tile it enters, diagonal steps included.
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

### Configuration

All balance values live in one validated server configuration. The approved starting values and the combat formula are in section 1.2 of `08_execution_plan.md`. Map zoom limits are client UI parameters.

## 2. Core Entities & Storage

### Storage rules

- The full authoritative state, RNG generator, movement queues, idempotency results, and resume tokens exist only in server RAM.
- Domain `Map`, `Set`, and ordinary objects are not serialized directly as Colyseus Schema. The room layer maps a safe view onto Schema/ArraySchema/MapSchema types supported by the installed Colyseus version.
- Do not publish a single, complete `GameState` to the room's shared state. The client receives only a per-player `PlayerView`; synchronization on reconnect conveys the current state, without a separate replay/snapshot event or history.
- The view version and sequence are per player. The authoritative state's global version is not sent to the client.
- `localStorage` stores `sessionId`, `roomId`, and a random `resumeToken`. The token is useful only during a match; leaving the lobby releases the seat at once (D17). The token remains valid until the end of the match or process restart; the server retains its binding in RAM. After resume rejection, the client clears stale data and returns to the lobby.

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
/** Combat resolves within one server step, so it is not a phase. */
export type GamePhase = 'lobby' | 'active' | 'ended'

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
  equipment: Partial<Record<ArtifactSlot, ItemId>>
  activePath: Coord[] | null
}

export interface Town {
  id: TownId
  ownerId: PlayerId
  position: Coord
  garrison: Army
  /** Level of the Townhall and of each unit building; 0 means not bought. */
  buildings: Partial<Record<BuildingId, number>>
  /** 0 for a unit until its building is bought. */
  weeklyGrowth: Partial<Record<UnitTypeId, number>>
  /** Units that can be bought; holds at most two weeks of growth. */
  availableRecruits: Partial<Record<UnitTypeId, number>>
}

/** What only the owner knows; the opponent gets a plain `Town`. */
export interface OwnTown extends Town {
  builtToday: boolean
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
  /** `typeId` names an entry of the artifact catalogue in the balance. */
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
      artifactId?: ItemId
      artifactType?: string // player views only
    }
  | { kind: 'item'; itemId: ItemId; artifactType?: string }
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

The domain validator ensures that `Army.stacks` contains no duplicate `unitTypeId`, counts are not negative, a hero carries no more than six artifacts and wears one per slot, and an active hero has a position on the board. The limit of two applies to active heroes; a defeated hero does not occupy a slot and can be bought back when the player has a free slot.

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
    town: OwnTown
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
  /** The cause of the ending; a null winnerId means a draw. */
  reason: 'town' | 'turn_limit' | 'disconnect'
  scoreByPlayer?: Record<PlayerId, number>
}

export interface LocalSession {
  sessionId: string
  roomId: string
  resumeToken: string
}
```

`unknown` cannot contain terrain, objects, or enemy data. `explored` contains only memorized terrain; the enemy's current position is sent only within the line of sight. Visibility is calculated using Chebyshev geometry around the player's own heroes; the radius remains a balance parameter. A player's hero and town may occupy the same town tile; the town itself does not count as occupying the tile for the hero.

### Movement and conflicts

- Steps run nominally every 250 ms. Under load, a tick may take longer, but steps are never skipped to catch up.
- Within a tick, routes advance in the order their commands were accepted. The board is updated after every step, before the next one is checked.
- A route longer than the remaining movement ends when the points run out. `INSUFFICIENT_MOVEMENT` applies only at zero points. A hero with an active route rejects another with `ILLEGAL_ACTION` (D5).
- Accepting a route checks only what the player knows. An undiscovered obstacle stops the hero when the step is attempted (D4).
- A step blocked by an obstacle or an allied hero stops the route and costs no movement.
- A step that the hero cannot afford stops the route; the hero keeps its remaining points. An attack costs the movement cost of its target tile.
- Route previews are the shortest route in steps, straight where possible, avoiding known obstacles; they go around visible neutral groups, which are obstacles unless they are the target (an intentional attack). A move that passes a visible neutral group is refused; the attack must be its last step. An undiscovered tile counts as one point and is open until the hero reaches it, as in movement (D4). A preview never reveals objects, guards, or seeds, changes no view, and is not stored in the request history.
- Any attempt to enter a tile occupied by an enemy hero starts combat. Between players this is a tactical battle (see below). Heroes never swap places or pass through each other.
- Combat stops the routes of its participants only; other routes continue. A running battle also locks its heroes and a besieged town.

### Tactical battles (between players)

- Fights between two heroes, and between a hero and a town garrison, are played on a hex battlefield: 8 × 8 by default, with impassable hexes. Camps and neutral groups keep automatic resolution.
- Only one battle runs at a time. A further attack waits and starts when the running battle ends. The turn does not end while a battle runs or waits.
- Each round goes through initiative levels 5 to 0. Each stack acts once per round: move, attack, shoot, wait or defend. Defend adds +1 defense until the stack's next activation.
- A melee stack that survives an attack strikes back once per round. Ranged stacks shoot without moving and draw no strike back.
- Both players see the battlefield and the stacks in the battle, and nothing else about the opponent. A player confirms a move or attack before it is sent.
- Either player may retreat with any unit that can act. The battle ends at once; the other side wins. The retreating hero keeps its surviving units and moves back (section 1.5 of `08_execution_plan.md`). A hero that stands in a town cannot retreat, on either side. A town garrison cannot retreat.
- The battle ends when one side has no units left or at the round limit (30). Both players see the winner and the losses.
- The unit values are proposals until the owner approves them (section 1.3 of `08_execution_plan.md`). The game rules are in `specs/001-tactical-combat/spec.md`.

### Combat and items

- An attacking step costs its movement point. A winning attacker enters the tile and stops; on a draw, it stays where it was (D8). Between players, the battle decides the outcome first; these consequences apply after it.
- A hero without units has zero strength. It draws with another empty army without effect and cannot capture an empty town (D11).
- If a hero defends the town tile, the attacker fights that hero first and then the garrison with its survivors, in one step. Capture requires winning both with at least one unit left (D10).
- A defeated hero's artifacts, worn and carried, drop one per tile, starting with the hero's own tile and then the nearest free tiles; items without a tile are destroyed. They drop before a winning attacker enters (D9).
- The inventory is limited to six artifacts; if it is full, the artifact remains on the map. Worn artifacts do not count.
- A hero can equip, swap and take off artifacts outside a battle, also after Ready. Only worn artifacts have an effect (section 1.7 of `08_execution_plan.md`).
- Exchanges move carried artifacts only; garrisons hold none.

### Town, exchange, and turns

- Hiring or buying back a hero requires a free town tile and fewer than two active heroes.
- An exchange requires two of the player's heroes on adjacent tiles, including diagonals, or a hero on its own town. It costs no movement, and neither side may have an active route (D6).
- The turn changes when both players are ready and no route is active. Ready cannot be withdrawn during a match. The first turn grants no income (D13).
- The match does not pause during a disconnect: the connected player can keep acting. The 60 seconds start when the server detects that the WebSocket has closed (D12).
- The first end condition processed is final (D14).
- The server logs the time, request ID, player, turn, and decision for every command. Logs are never sent to clients.

## 3. API & DTOs

### Transport and synchronization

- Express serves the static client and a technical health endpoint. Gameplay commands and updates operate through Colyseus/WebSocket; there is no REST command endpoint.
- A single room instance accommodates two players; the lobby and match use the same room. After a match ends, a new room accepts joins, and the old one remains only for reading the result. A new match requires a fresh join and renewed readiness from both players.
- A new client joins without a token; resumption provides `resumeToken` in the join options together with `roomId`. The token is random, validated server-side, and is not authentication for public deployment.
- State synchronized through Colyseus is filtered individually for each client. Do not send a shared, unfiltered `GameState`. On reconnect, the client receives the current filtered state without replaying events or using a separate `state.snapshot` message type.
- Commands have a `requestId` and a view version on which the client based its action. The server executes mutations in acceptance order, validates them against the current state, and guarantees idempotency through a RAM cache. An older view version is not a reason for rejection on its own (D3).
- There is no separate positive ACK. Rejection sends `command.rejected`; acceptance is confirmed by a filtered state change (including movement/readiness state). Every accepted command must change state visible to its sender.

### Client → server

```ts
export interface ClientCommandEnvelope {
  requestId: string
  expectedViewVersion: number
  command: ClientCommand
}

export type ClientCommand =
  // settingsRevision: that of the settings that the player has on screen
  | { type: 'lobby.ready'; ready: boolean; settingsRevision: number }
  // only the changed settings; a resource pair may name one resource
  | { type: 'lobby.configure'; changes: MatchSettingChanges }
  | { type: 'lobby.resetSettings' }
  | { type: 'turn.ready' }
  | { type: 'hero.move'; heroId: HeroId; path: Coord[] }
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
  | { type: 'town.build'; townId: TownId; buildingId: BuildingId }
  | { type: 'hero.buyBack'; townId: TownId; heroId: HeroId }
  | { type: 'hero.equip'; heroId: HeroId; itemId: ItemId }
  | { type: 'hero.unequip'; heroId: HeroId; slot: ArtifactSlot }

export type ArmyEndpoint =
  { kind: 'hero'; heroId: HeroId } | { kind: 'townGarrison'; townId: TownId }

export interface UnitTransfer {
  unitTypeId: UnitTypeId
  count: number
  direction: 'sourceToTarget' | 'targetToSource'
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
  | CommandRejectedMessage
  | CombatResolvedMessage
  | MatchEndedMessage
  | MatchStartFailedMessage

// Both players stay in the lobby, unready: no valid map could be generated.
export interface MatchStartFailedMessage {
  type: 'match.startFailed'
}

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

`lobby.configure` and `lobby.resetSettings` are accepted only in the lobby (`INVALID_PHASE` otherwise). A value that is unknown in type or outside its limits, including an odd artifact count, makes the whole command `INVALID_REQUEST`; a change that alters nothing is `ILLEGAL_ACTION`. A `lobby.ready` with `ready: true` and another `settingsRevision` than the current one is `STALE_STATE`. A higher revision is what confirms a change to the client. The types and limits are in `specs/004-lobby-game-settings/data-model.md`.

Combat and match-end messages are delivered privately in a safe projection for the recipient. Battles between players use `battle.act`, the battle view in `PlayerView`, and `battle.ended` (see `specs/001-tactical-combat/contracts/battle-protocol.md`). `combat.resolved` stays for neutral fights. They must not reveal enemy data outside the player's visibility. If validation fails and the command was based on an older view, the error is `STALE_STATE`; otherwise, it is the specific error. A view version newer than the current one is `INVALID_REQUEST`. A rejected command has no effect, and the full state never appears in the error. The same `requestId` with the same payload does not reapply the effect; using it with a different payload produces `REQUEST_ID_REUSED`.

### Minimal room contract

```ts
export interface JoinOptions {
  resumeToken?: string
}

export interface PublicRoomState {
  /** Safe metadata for both players; no hidden map or opponent state. */
  phase: GamePhase
  playerCount: number
  seats: Array<{ seat: 0 | 1; connected: boolean; ready: boolean }>
  /** Of the running match, or for the next one; holds no map or opponent data. */
  settings: MatchSettings
  /** Starts at 0 in each room and rises with every change of the settings. */
  settingsRevision: number
}

export interface ClientSynchronizedState {
  public: PublicRoomState
  /** Synchronized only with the client to which it applies; absent until a match starts. */
  playerView?: PlayerView
}
```

`ClientSynchronizedState` is a contract for the recipient's view, not one shared room payload. The Schema version must filter `playerView` per client, and the shared state may contain only safe metadata. Command and state field names constitute the application contract independently of the specific `@colyseus/schema` version; serialize and test the payload for both players, not only the UI rendering.

## 4. UI Plan

### Screen tree

```text
Application
├── LobbyScreen
│   ├── ConnectionBanner
│   ├── Tabs (Players, Settings)
│   ├── PlayerSeats
│   ├── SettingsPanel (Game and Map groups; Reset to defaults)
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
        ├── HeroScreen
        ├── CombatResultModal
        └── MatchEndScreen
```

### View states

- **Connecting / lobby:** connection status, available places, readiness; the match does not start before both players are ready. The Settings tab shows every value, its default and limits; switching tabs does not change readiness. A notice says when the settings changed or when no map could be made.
- **Active turn:** map, resources, turn/week, selected hero/town, remaining movement points, readiness, and active routes.
- **Movement preview:** the route and its total cost come from the server's `route.preview` answer; the available range is a local unit-step hint only, and it ignores movement costs. Approval occurs on the second tap.
- **Movement in progress:** server-confirmed position animation; taps do not change the authoritative position.
- **Exchange / town:** local form changes until approval; closing/canceling does not send a transfer.
- **Combat:** blocking result modal with a close button; after closing, the map becomes interactive again and the participant's route remains stopped. Battles between players use the battle screen (portrait board with Wait, Defend, Cancel and Confirm) and a battle result modal.
- **Reconnect:** non-blocking banner with a reconnection attempt and a waiting indicator. The client does not send commands without an active connection. After 60 seconds, it shows the disconnect result and a new lobby.
- **Match end:** winner/draw, reason, and result; “Return to lobby” button. A new match requires both players to join again and confirm readiness.

### Gestures and map behavior

- Portrait orientation; drag pans the map and pinch changes zoom. Zoom limits are UI parameters.
- The camera does not automatically center on the hero, town, or selection.
- Tapping a player's own hero or town selects the object and shows details; selection also works from the bottom bar.
- With a hero selected, the first tap on a target tile, including an object or undiscovered tile, shows the route and the next tap approves it. Changing the target replaces the local preview. The preview itself consumes no movement.
- Entering an object triggers server-side resolution. The UI presents only the confirmed result; an item at full inventory remains on the map.
- Opponent movement is displayed only when their hero is within the current line of sight. Previously discovered tiles retain terrain but not an outdated enemy position.

### Panels and modals

- **HUD:** Gold, Wood, turn/week number, connection status, readiness status, “Ready” button, shortcuts for up to two heroes and the town.
- **Town panel:** full screen with Garrison, Recruitment, and Heroes tabs; resources are visible in every tab. The Recruitment tab shows the available pool and prices; bought units go to the garrison. It also shows the Townhall and each unit's building with the level, effect, and next price; a purchase is confirmed, and a town builds once a day. The Heroes tab covers hiring and buyback.
- **Exchange modal:** source and target, unit stacks and items, `+`/`-` controls, local preview of changes, “Approve” and “Cancel” buttons. Approval sends one `army.exchange`.
- **Hero screen:** opened with “Hero” in the selection panel; a silhouette with six slots, the inventory, the summed changes, and Equip and Take off. An artifact on a visible tile shows its name, slot and level, not its changes.
- **Combat modal:** winner/draw, losses, and a brief result; blocks map interaction until explicitly closed. Details are visible only within the permissions of `PlayerView`. Battles between players show the same winner and losses in the battle result modal.
- **Match-end screen:** winner or draw, reason (town, turn limit, disconnect), numeric result, and return to lobby.

### Error and pending states

- A rejected command shows a concise message with `GameError.code`; it does not display the change as accepted.
- While waiting for a state change, an accepted command may be marked pending; after an error, the client removes pending status and shows a message.
- After `STALE_STATE`, the client replaces the local view with the latest server synchronization and does not retry the command automatically.
- All mutating controls are disabled after WebSocket loss, even if the map remains visible beneath the banner.
