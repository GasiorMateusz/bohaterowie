# System Architecture and Technical Design

- **Stage:** 3 of 6 — System Architecture & Technical Design
- **Status:** POC architecture; balance values remain to be determined
- **Scope:** one game for two Android phones on a single LAN; the server runs on a laptop.

This document expands on the requirements in [02_functional_requirements.md](./02_functional_requirements.md). In case of discrepancies, the architectural decisions below describe the agreed direction for the POC; unresolved game rules remain explicitly marked as TBD.

## 1. Decision Summary

| Area           | POC Decision                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Server         | Node.js LTS + TypeScript + Express, running on a laptop; the server is the authoritative game engine                          |
| Android Client | PWA in the browser: TypeScript + Phaser 3                                                                                     |
| Transport      | JSON over REST for commands and state reads; WebSocket for real-time updates                                                  |
| Lobby          | One lobby, one active game, two seats; the host page shows a QR code with the connection address                              |
| Game State     | Full authoritative state of the active game in server RAM; no SQLite and no persistent storage                                |
| Server Restart | Loss of the current game; start a new lobby and a new random map                                                              |
| Identity       | No accounts or persistent authentication; anonymous seats, recovery of a missing seat according to “first come, first served” |
| Movement       | The client sends a validated route; the server validates and executes it step by step, nominally every 250 ms                 |
| Concurrency    | Commands are ordered according to server acceptance; every subsequent step is checked against the updated board               |
| Fog of War     | The server creates a separate, filtered view for each player; hidden data is not sent to the client                           |
| Tests          | Vitest for the engine/rules and an E2E test on two phones over LAN                                                            |

We choose a PWA with TypeScript and Phaser 3 from the start: it is simpler to run and test on two phones than React Native/Expo. The entire system runs in the Android browser over HTTP on the LAN.

## 2. Component Architecture

```mermaid
flowchart LR
    A[Telefon Android A<br/>PWA + Phaser] <-->|REST JSON + WebSocket| S
    B[Telefon Android B<br/>PWA + Phaser] <-->|REST JSON + WebSocket| S

    subgraph Host laptop
        S[Node.js + TypeScript<br/>Express + WebSocket]
        H[Host page<br/>QR + server status]
        R[Command router<br/>validation, idempotency, versions]
        E[Game engine<br/>turns, movement, combat, economy]
        M[(Match state in RAM<br/>full authoritative state)]
        F[Fog of War filter<br/>player A / B view]
        S --> H
        S --> R
        R --> E
        E <--> M
        E --> F
        F --> S
    end
```

### Responsibilities

- **Express** serves the host page, REST API, and handles HTTP errors.
- **WebSocket handler** delivers the current state appropriate to the given player. Game actions are accepted through REST.
- **Command router** assigns commands their server acceptance order and checks `requestId`, `expectedStateVersion`, the player seat, and the request's basic validity.
- **Game engine** is the only place where positions, resources, armies, cities, visibility, and match phase are changed.
- **Match state in RAM** includes the board, both players, movement queues, game phase, the per-player sequence counter, the idempotency cache, the RNG seed, and the reconnect waiting deadline.
- **Fog of War filter** creates a separate `PlayerView` for each player before sending a response or event.
- **Client** sends intentions and displays server-confirmed state. It is not authoritative for movement, combat, resources, or visibility.

### Running on a Laptop

1. Start the Node.js server on a network interface that is accessible to the phones.
2. The laptop host page displays the LAN address and a QR code leading to the game.
3. The two phones scan the QR code and join the single lobby. A third device receives the “match full” error.
4. If the laptop has multiple interfaces (for example, Wi-Fi and a hotspot), the host page should display the LAN addresses so that the correct QR code can be scanned.

The port should be configurable through an environment variable; the proposed POC default value is `3000`. The laptop system firewall must allow incoming LAN connections on this port.

## 3. Communication Protocol

### REST and WebSocket

- **REST/HTTP**: joining the lobby, reading state, sending commands, and receiving synchronous confirmation of acceptance or rejection.
- **WebSocket**: the server sends the complete, filtered player state after changes that affect that player's view.
- **Format**: JSON in REST and WebSocket.
- **API Versioning**: `/api/v1/`.
- **LAN POC**: plain HTTP and WebSocket (`ws://`); TLS and user accounts are outside scope. The Android client must be configured to communicate over HTTP on the LAN.
- **Movement in Progress**: the HTTP response confirms acceptance of the movement command; actual steps and positions are published through WebSocket.
- **Reconnect**: after reconnecting, the server returns the player's current full state and current sequence number, then sends further updates. The server does not replay the history of all previous events.

The sequence counter and state version are **per player**. A global counter could reveal that an invisible change occurred for a given player, creating a Fog of War side channel.

### Endpoints

| Method / path                                                        | Purpose                                                          |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `GET /`                                                              | Host page with the LAN address, QR code, and lobby/server status |
| `GET /api/v1/health`                                                 | Server process state, with no game data                          |
| `GET /api/v1/lobby`                                                  | State of the single lobby, free/occupied seats, and phase        |
| `POST /api/v1/lobby/join`                                            | Attempt to occupy an available lobby seat                        |
| `GET /api/v1/matches/{matchId}/state?playerId=...`                   | Current full `PlayerView`; never the full internal state         |
| `POST /api/v1/matches/{matchId}/commands`                            | Send a game command                                              |
| `WS /api/v1/matches/{matchId}/events?playerId=...&afterSequence=...` | Snapshot after connection/reconnect and subsequent state updates |

`playerId` is an identifier for a seat in the current match, not a secret or authentication credential. The first anonymous client may occupy an available or vacated seat. This is a deliberate POC simplicity trade-off, not a secure identity mechanism.

### Command Contract

Common REST envelope:

```json
{
  "requestId": "uuid",
  "playerId": "player-1",
  "expectedStateVersion": 12,
  "command": {
    "type": "move",
    "heroId": "hero-1",
    "path": [
      { "x": 4, "y": 7 },
      { "x": 5, "y": 7 },
      { "x": 5, "y": 8 }
    ]
  }
}
```

Commands include at least:

- `move` — hero and route selected by the client; the server validates every step.
- `interact` — separate interaction with an object on the tile, for example, collecting a resource.
- `exchange` — transfer of units or an item between the player's hero and another hero/garrison.
- `recruit` — recruitment into a city's garrison.
- `buyHero` — redemption of an available hero in a city.
- `ready` — lock the player's actions and indicate readiness to end the turn.

Example acceptance confirmation:

```json
{
  "requestId": "uuid",
  "status": "accepted",
  "stateVersion": 13,
  "message": "Command accepted; movement progress will be sent over WebSocket."
}
```

Commands other than movement may also return the current filtered state in the response. After movement, position should be considered changed only after receiving the confirmed state.

### WebSocket Messages

After establishing a connection and after reconnect:

```json
{
  "type": "state.snapshot",
  "sequence": 21,
  "stateVersion": 13,
  "view": { "matchId": "match-1", "turn": 4, "visibility": [], "ownPlayer": {} }
}
```

After a change visible to the recipient:

```json
{
  "type": "state.updated",
  "sequence": 22,
  "stateVersion": 14,
  "view": { "matchId": "match-1", "turn": 4, "visibility": [], "ownPlayer": {} }
}
```

`view` is the player's complete, filtered state, not a delta. If the client detects a sequence gap, it fetches `GET .../state` or reconnects the WebSocket and replaces the local state with the latest snapshot. A change invisible to the player does not increase that player's sequence or view version.

### Error Responses

Common format:

```json
{
  "error": {
    "code": "STALE_STATE",
    "message": "The client state is stale.",
    "requestId": "uuid",
    "currentStateVersion": 14,
    "currentView": {}
  }
}
```

| HTTP  | Example codes                                                                     | Meaning                                                                              |
| ----- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `400` | `INVALID_REQUEST`, `INVALID_PATH`                                                 | Invalid JSON or request shape                                                        |
| `404` | `MATCH_NOT_FOUND`, `PLAYER_NOT_FOUND`                                             | Unknown match or seat                                                                |
| `409` | `STALE_STATE`, `MATCH_FULL`, `PLAYER_READY`, `INVALID_PHASE`, `REQUEST_ID_REUSED` | Version, lobby, or phase conflict; the command was not executed                      |
| `422` | `INSUFFICIENT_MOVEMENT`, `ILLEGAL_ACTION`, `INSUFFICIENT_RESOURCES`               | Valid request, but disallowed action                                                 |
| `5xx` | `INTERNAL_ERROR`                                                                  | Server error; the log contains diagnostics, while the client receives a safe message |

For `409 STALE_STATE`, the server returns the current `currentView` appropriate to that player. Responses must not reveal hidden coordinates or data for enemy objects.

## 4. Data Model

The following types describe the contract and domain boundaries. Unit statistics, prices, movement points, vision range, and balance remain configurable/TBD; sample identifiers should not be treated as final names in the game.

### Internal Authoritative State

```ts
type PlayerId = string
type HeroId = string
type CityId = string
type ItemId = string
type UnitTypeId = string
type ResourceType = 'gold' | 'wood'

interface Coord {
  x: number
  y: number
}

interface UnitStack {
  unitTypeId: UnitTypeId
  count: number
}

interface Hero {
  id: HeroId
  ownerId: PlayerId
  position: Coord | null // null after defeat or loss of position on the board
  movementRemaining: number
  army: UnitStack[]
  inventory: ItemId[]
  activePath: Coord[] | null
}

interface City {
  id: CityId
  ownerId: PlayerId
  position: Coord
  garrison: UnitStack[]
  weeklyGrowth: Partial<Record<UnitTypeId, number>>
}

interface PlayerState {
  id: PlayerId
  seat: 0 | 1
  connected: boolean
  ready: boolean
  resources: Record<ResourceType, number>
  heroes: HeroId[]
  cityId: CityId
  exploredCells: Set<string>
}

interface GameState {
  matchId: string
  phase: 'lobby' | 'active' | 'combat' | 'ended'
  turn: number
  stateVersion: number // internal and global; do not send to clients
  mapSeed: number
  rngState: string // RNG state for reproducible resolution within the match
  map: MapCell[][]
  players: Record<PlayerId, PlayerState>
  heroes: Record<HeroId, Hero>
  cities: Record<CityId, City>
  objects: Record<string, MapObject>
  pendingCombat: CombatState | null
  nextAcceptedOrder: number
  requestResults: Map<string, CachedCommandResult>
  disconnectDeadlineByPlayer: Map<PlayerId, number>
}
```

Additional structures indexing tiles, pending movements, and visibility may be stored in memory. This does not change the authoritative domain model.

### Map Tiles and Objects

```ts
type MapObject =
  | {
      kind: 'resource'
      resource: ResourceType
      amount: number
      collected: boolean
    }
  | { kind: 'camp'; unitTypeId: UnitTypeId; count: number; cleared: boolean }
  | { kind: 'item'; itemId: ItemId; collected: boolean }
  | { kind: 'neutral'; stacks: UnitStack[]; defeated: boolean }
  | { kind: 'city'; cityId: CityId }

interface MapCell {
  terrain: string
  blocked: boolean
  objectId?: string
}

interface CombatState {
  participants: PlayerId[]
  heroIds: HeroId[]
  cityId?: CityId
  status: 'resolving'
}
```

The POC map has dimensions **20 × 20**. The adjacency geometry (4 or 8 directions) remains to be confirmed and should be a single parameter of the rules/pathfinding.

### Filtered Player View

```ts
interface PlayerView {
  matchId: string
  phase: GameState['phase']
  turn: number
  stateVersion: number // viewVersion visible only to this player
  sequence: number // increments separately for this player
  visibility: Array<{
    coord: Coord
    state: 'unknown' | 'explored' | 'visible'
    terrain?: string
    visibleObject?: MapObject
  }>
  ownPlayer: {
    id: PlayerId
    ready: boolean
    resources: Record<ResourceType, number>
    heroes: Hero[]
    city: City
  }
  visibleEnemies: Array<{
    playerId: PlayerId
    heroes: Array<Pick<Hero, 'id' | 'position' | 'army'>>
    city?: City
  }>
  result?: {
    winnerId: PlayerId | null
    reason: 'city' | 'turn_limit' | 'disconnect' | 'draw'
  }
}
```

Serialization rules:

- An `unknown` tile contains no terrain, object, or information about whether an opponent is present.
- `explored` shows only discovered terrain; an enemy unit outside the current vision range is omitted.
- `visible` may contain an object or enemy visible within the current vision range.
- The view must not contain the internal `GameState`, the global `stateVersion`, hidden coordinates, the full pool of enemy heroes, or RNG state.
- After a change in vision range, previously discovered terrain remains discovered, but the enemy's current position disappears from the view.

## 5. Game and Turn State Machine

```mermaid
stateDiagram-v2
    [*] --> LobbyWaiting: server creates map and lobby
    LobbyWaiting --> LobbyReady: two players joined
    LobbyReady --> LobbyReady: player changes readiness
    LobbyReady --> ActiveTurn: both players ready

    ActiveTurn --> PlayerLocked: player clicks Ready
    PlayerLocked --> ActiveTurn: other player is still moving
    ActiveTurn --> ReconnectWait: player disconnects
    PlayerLocked --> ReconnectWait: player disconnects
    ReconnectWait --> ActiveTurn: client reclaims the seat before timeout
    ReconnectWait --> MatchEnded: 60 seconds elapse; draw

    ActiveTurn --> Combat: encounter/attack or entering an enemy city
    Combat --> ActiveTurn: combat resolved; participating routes stopped
    ActiveTurn --> MatchEnded: city captured or turn limit reached
    PlayerLocked --> MatchEnded: city captured or turn limit reached

    MatchEnded --> LobbyWaiting: new map/lobby; both players must ready again
```

### Turn Transition

1. A player who clicks “Ready” is locked out of new commands until the next turn.
2. Routes already in progress finish according to server validation before the turn changes.
3. When both players are ready, the server increments the turn number exactly once.
4. The server grants the daily resource increase and restores heroes' movement points.
5. Unit growth in a city is applied according to the configurable weekly cycle.
6. Both players return to the active-turn state.

The exact length of a week and the turn limit have not been established; they remain configuration parameters.

## 6. Parallel Movement and Conflict Resolution

### Movement Execution

1. The client selects a route for preview; on the second tap, it sends the selected steps through `move`.
2. The server assigns the accepted command an increasing internal `acceptedOrder`.
3. Every step of the route is validated by the server: tile adjacency, traversability, current movement points, hero state, and the current board.
4. Steps are executed nominally every **250 ms**. The server may extend the tick to **1 second**; completing all required actions takes priority, so under overload the tick may take longer. The server does not skip steps to “catch up” on time.
5. Movements are resolved sequentially according to acceptance order. After each step, the board state is updated before the next intention is resolved.
6. The client cannot start a second route in parallel for the same hero. Movements by different heroes may execute in parallel, provided their routes do not involve active combat or a turn lock.
7. If a legal step cannot be executed, the hero stops. Movement points are not consumed by the blocked attempt; they are consumed by completed steps and separate actions according to the game rules.

### Deterministic Conflict Rule

- A stable, internal `acceptedOrder` resolves commands accepted within the same tick window; the result does not depend on UI processing order.
- If two heroes are heading for the same free tile, the first accepted step occupies it. A subsequent attempt to enter a tile already occupied by an enemy triggers combat.
- Every attempt to enter a tile occupied by an enemy hero triggers combat.
- Passing movements that involve swapping positions are blocked; heroes cannot pass through one another or swap occupied tiles.
- Meeting allied heroes stops movement and enables exchange; it does not trigger combat.
- A meeting or attack stops the routes of participating heroes. Other unrelated movements may continue.
- After combat is resolved, the combat participant's route remains stopped; the winner can resume the earlier route only after submitting a new movement command.
- An enemy hero entering a city tile triggers combat with the garrison; capturing the city ends the match immediately.

### Auto-Resolve Determinism

Auto-resolve may use randomness. The server is the only entity that performs random draws; the map seed and match RNG state are stored in RAM. Thus, the initial combat state together with the RNG state allows the result to be reproduced in tests. The server resolves ties. The formula for strength, losses, and unit-type effects remains outside this architecture and requires a gameplay decision.

## 7. Fog of War

- The server maintains separate sets of discovered tiles for each player.
- Discovered terrain remains visible until the end of the match.
- Enemy hero visibility is recalculated based on the current positions of the player's own heroes and the established vision range.
- Each player's view is created through a projection/filter of the full state after every change, before a REST response or WebSocket send.
- Error responses, sequence counters, state versions, and logs available to the client must not reveal hidden changes.
- Server logs may contain the full state locally for debugging only; they are not sent to the phones.
- The Fog of War security test checks serialized JSON, not only what the UI visually hides.

## 8. Idempotency, Versioning, and Reconnect

### Command Idempotency

- Every command has a `requestId` unique within the player's seat and the match.
- The server keeps command result caches in RAM until the end of the match.
- Repeating the same `requestId` with the same payload returns the previous result and does not repeat the effect.
- The same `requestId` with a different payload returns `409 REQUEST_ID_REUSED`.
- The cache is cleared after the match ends or resets; no persistent cache exists across server restarts.

### State Version

- The command contains the `expectedStateVersion` of the view provided to the client.
- The server serializes mutations, checks the version, and validates the action against the current state.
- A version mismatch produces `409 STALE_STATE` and the current `PlayerView`; a rejected command does not change the game.
- Versions and sequences are per player to avoid creating a Fog of War information side channel.

### Disconnection and Seat Recovery

- Match state remains in RAM while the client is disconnected.
- The server waits up to **60 seconds** for the WebSocket client occupying the missing seat to reconnect. The first client has priority; there are no accounts, persistent tokens, or reliable identity verification.
- Returning before the timeout restores the current view and continues the same game; previous events are not replayed, only the current snapshot is delivered.
- After 60 seconds without reconnecting, the match ends in a draw. The server enters a new lobby with a new map; for the next game, both players must click “Ready” again.
- After any match ends, the new match has fresh state and a fresh RNG seed.
- Restarting the server process interrupts the current match and creates a new game in a new lobby; there is no recovery from disk or a saved session.

**POC Risk:** any LAN client that can connect to the server can occupy an open seat or impersonate a player. This is an accepted compromise for tests on a trusted network; it is not suitable as a model for public deployment.

## 9. Non-Functional Requirements (NFR)

| ID     | Requirement                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Authoritative server; the client does not locally confirm changes to position, resources, combat, or outcome.                                                       |
| NFR-02 | Support one match, two players, and a 20 × 20 map on a laptop without external services or databases.                                                               |
| NFR-03 | On a stable LAN, a change accepted by the server reaches the second client in no more than **1 second**.                                                            |
| NFR-04 | Movement advances steps at a nominal interval of **250 ms**; under overload, it does not skip steps, and the tick may become longer.                                |
| NFR-05 | Reconnect before **60 seconds** preserves the match if the server process remains running and the WebSocket connection is reopened after it closes.                 |
| NFR-06 | After restart, no persistence is silently simulated: a new process starts a new game and a new map.                                                                 |
| NFR-07 | Every mutating operation has a `requestId`; repetition does not duplicate an effect during the match lifecycle.                                                     |
| NFR-08 | Invisible information is absent from every client payload and API error.                                                                                            |
| NFR-09 | Validation of an invalid or stale command does not change state; the client receives a structured error that can be displayed.                                      |
| NFR-10 | The server logs the time, requestId, command, player/seat, turn/tick, validation decision, and errors. It does not log data as confirmed effects before validation. |
| NFR-11 | The client shows connection status, reconnect status, and API errors; pending commands are not presented as confirmed changes.                                      |
| NFR-12 | Testability: domain logic and the random-number generator are separated from Express/WebSocket and allow deterministic tests with a fixed seed.                     |

## 10. Testing and Acceptance Criteria

### Automated Tests

Vitest for domain modules and the API:

- a command with a valid `requestId` executes its effect once; repetition returns the same result;
- a mismatched `expectedStateVersion` returns `409` and does not change state;
- movement validates every step and does not consume a point for a blocked attempt;
- two routes to the same tile produce the same result for the same acceptance order;
- entering an enemy tile triggers combat, swapping occupied tiles is blocked, and allied heroes meeting do not fight;
- after combat, the participant's route remains stopped; continuation occurs only after a new command, while unrelated routes continue;
- clicking “Ready” blocks commands for that player; the second ready action starts exactly one new turn and grants the daily increase exactly once;
- capturing a city ends the game; a 60-second disconnection timeout ends the match in a draw;
- the filtered state contains no enemies outside vision range or hidden data in any JSON field;
- the same seed and RNG state produce a repeatable map and auto-resolve outcome.

### Two-Phone E2E Test

1. The server starts on the laptop; the host page shows a working QR code/LAN address.
2. Two Android phones join the same lobby and see the same game within the information permitted by Fog of War.
3. A third device cannot occupy a seat and receives “match full.”
4. One player's movement is visible to the other through WebSocket, and the authoritative position does not change before server acceptance.
5. A collision and combat give both clients a consistent outcome; each player's view remains filtered.
6. Refreshing or disconnecting for less than a minute and reconnecting restores the current snapshot.
7. A disconnection test lasting more than a minute ends the match in a draw and starts a new lobby requiring renewed readiness.
8. Restarting the server during a match starts a new match; the old state is not restored.
9. On a stable LAN network, a change accepted by the server reaches the second phone within one second.

## 11. Open Decisions and Boundaries

The following gameplay values were left to be determined in Stage 2/implementation and do not affect the architecture choice:

- turn limit, number of turns per week, and the exact value of the daily increase;
- unit types/statistics, prices, weekly growth, recruitment and hero redemption costs;
- movement points, vision range, board adjacency geometry (4/8 directions), object distribution, and details of legal map generation;
- the auto-resolve formula, winner losses, defeated neutral monster rules, and the detailed city-capture condition;
- a new lobby after match end does not preserve readiness or occupied ready seats; both players must rejoin and confirm readiness.

To confirm before implementing networking:

1. **WebSocket closure:** connection loss is detected exclusively by closing the WebSocket connection; REST may continue to work, but does not start or stop the reconnect timeout.
2. **Liveness:** we do not use heartbeat or separate REST inactivity detection; the 60-second counter starts when the WebSocket closes.
3. **Reconnection:** after reconnecting, the server returns a full snapshot of the appropriate player view, followed by current updates.
4. **Host address:** with multiple laptop interfaces, determine whether automatic address selection is sufficient or whether the host page should allow manual interface selection.

Before deployment outside a trusted LAN, at least seat authentication, session hijacking protection, transport encryption, request limits, and a persistent state recovery strategy will be needed. They are not required for the local POC.
