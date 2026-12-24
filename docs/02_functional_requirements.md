# Functional Requirements — POC for a Mobile Turn-Based Game in the Heroes III Style

**Stage:** 2 of 6 — functional requirements  
**Status:** requirements draft for the POC  
**Scope:** a two-player match on Android devices in the same local network; the game server runs on a laptop.

## 1. Goal and Scope

This document describes the POC behavior: lobby, authoritative server logic, game states, player actions, parallel movement, combat, economy, cities, UI, errors, and reconnection. The POC is to enable a short two-player match on a random map with parallel turn execution.

The scope does not include advanced combat balancing, item-based stat bonuses, advanced graphics, player accounts, or a permanent database.

## 2. MoSCoW Priorities

- **Must** — required for the POC to be playable.
- **Should** — important for the POC, but may be deferred if it blocks basic gameplay.
- **Could** — optional enhancement.
- **Won't (POC)** — deliberately outside the scope of this POC.

## 3. Game States

1. **Lobby — waiting for players:** one available lobby instance with a random map; players join it.
2. **Lobby — ready:** each of the two players may mark themselves as “Ready.” Once both players are ready, the match starts automatically.
3. **Match — active turn:** players perform actions in parallel. All movement of accepted heroes belonging to both players may be executed in parallel.
4. **Match — player ready:** the player's new actions are blocked until the other player clicks “Ready”; movements already started finish according to server validation.
5. **Match — waiting to return:** after a WebSocket disconnection, the match waits for up to 1 minute for reconnection. The session is not stored permanently.
6. **Match over:** victory is achieved by capturing the enemy city, or a result is determined by reaching the turn limit; a draw is an allowed outcome.
7. **New match:** after the match ends, a new match is created on a new random map.

## 4. Functional Requirements

### A. Server and Game State

| ID    | Requirement                                                                                                                                                               | Priority | Acceptance Criteria                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-01 | The server is the only authoritative source of the game state. The client sends intentions, and the server validates them and publishes accepted changes to both players. | Must     | Without an accepted server response, the client does not permanently change position, resources, armies, or combat results. A rejected action does not change the game state. |
| FR-02 | The server maintains at least the map, players, heroes and their armies, cities and garrisons, resources, movement points, visibility, and phase/turn state.              | Must     | After synchronization, both clients see a consistent state within the information permitted to be disclosed.                                                                  |
| FR-03 | The server validates the legality of every action, including movement-point availability, resources, the hero, and the action target.                                     | Must     | An illegal action does not consume resources or movement points and returns a displayable error to the client.                                                                |

### B. Lobby, Start, and Reconnection

| ID    | Requirement                                                                                                                                                                                  | Priority | Acceptance Criteria                                                                                                                                                                                                   |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-04 | The POC provides one lobby that players join; the lobby is associated with a random map.                                                                                                     | Must     | A player opening the application can join the existing lobby; the application does not require creating or entering a room code.                                                                                      |
| FR-05 | The lobby supports two players. Each player may mark themselves ready, and the match starts automatically once both are ready.                                                               | Must     | With only one player ready, the match does not start; once the second player is ready, the server starts the same match for both players.                                                                             |
| FR-06 | After a refresh or temporary loss of connection, the client can reconnect to the same active match. The session state is not stored locally or permanently; no session identifier is stored. | Must     | If the player returns before the time limit, the server restores the current match state without resetting it. After a server restart, the previous match no longer exists and a new lobby with a new map is created. |
| FR-07 | When a player disconnects, the server preserves the state and waits for up to 1 minute for reconnection. Loss of connection is detected through closing the WebSocket connection.            | Must     | If the player returns before the minute expires, they continue the same match. After the time limit, the match ends in a draw.                                                                                        |
| FR-08 | After a match ends, the server transitions to a new lobby with a new random map. Lobby contents are not carried over automatically.                                                          | Must     | Ending by victory or draw leads to a new lobby, and the previous match state is not reused in the new match. Both players confirm readiness again.                                                                    |

### C. Turns and Time Economy

| ID    | Requirement                                                                                                                                      | Priority | Acceptance Criteria                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-09 | Player turns are parallel; a player may perform actions while the other player is still executing their turn.                                    | Must     | One player's action does not wait for the other player's turn to end, except for server-side conflict resolution.                               |
| FR-10 | Clicking “Ready” blocks all further actions by that player until the other player clicks “Ready.”                                                | Must     | The server rejects actions from a ready player until the other player ends their turn.                                                          |
| FR-11 | Once both players are ready, the server starts the next turn, applies the daily resource increment, and replenishes the heroes' movement points. | Must     | The daily increment and replenishment occur exactly once per new turn; unused movement points from the previous turn do not carry over.         |
| FR-12 | Units in a city grow weekly, subject to limited growth.                                                                                          | Must     | Growth occurs no more than once per weekly cycle; the exact cycle duration and growth amount are configurable/determined before implementation. |
| FR-13 | When the turn limit is reached, the player with the greater combined amount of resources and units wins; equal totals produce a draw.            | Must     | The server calculates the result for both players after the same turn; equal scores return the result “draw.”                                   |

### D. Map, Camera, and Visibility

| ID    | Requirement                                                                                                                                               | Priority | Acceptance Criteria                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| FR-14 | The server generates a map with obstacles, resources, camps, items, neutral monsters, and two starting cities.                                            | Must     | A new match receives a map containing the required object categories and one starting city for each player.                     |
| FR-15 | The map is larger than the screen, and it can be moved with a drag gesture in portrait orientation; the camera does not center automatically on the hero. | Must     | Sliding a finger changes the visible part of the map, and selecting/moving a hero does not automatically reposition the camera. |
| FR-16 | Discovered terrain remains permanently visible; an enemy hero is visible only within the current line-of-sight range of the player's own heroes.          | Must     | Leaving line of sight hides the enemy without covering previously discovered terrain again.                                     |

### E. Hero Selection and Movement

| ID    | Requirement                                                                                                                                                                                                                  | Priority | Acceptance Criteria                                                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-17 | A player selects a hero or city using the bottom bar or by tapping an object on the map.                                                                                                                                     | Must     | Both methods refer to the same object and update its selection state.                                                                                             |
| FR-18 | Movement is two-stage: the first tap determines and displays a route, and the second confirms its execution.                                                                                                                 | Must     | Simply selecting a destination does not start movement; only the second tap sends the movement command to the server.                                             |
| FR-19 | Each hero has a fixed number of movement points per turn. Routes for all heroes may be executed in parallel, and unused points are lost at the end of the turn.                                                              | Must     | The server does not allow the assigned limit to be exceeded; movement of different heroes is performed simultaneously according to command acceptance order.      |
| FR-20 | If a route exceeds the remaining movement points, the hero travels the longest legal segment covered by the remaining limit and stops.                                                                                       | Must     | The hero does not exceed the limit or continue moving on the next turn without a new player command.                                                              |
| FR-21 | The server executes movement one tile at a time and stops it on an object requiring action, a hero encounter, or a collision.                                                                                                | Must     | Every step is validated by the server; movement does not bypass an object, combat, or conflict along the route.                                                   |
| FR-22 | Entering a tile containing an object does not perform an interaction automatically. The player separately orders collection or another action; each such action consumes 1 movement point.                                   | Must     | After stopping on an object, the UI offers the appropriate action; the server rejects it if no movement point is available and does not perform it automatically. |
| FR-23 | Enemy movements may occur in parallel. A hero cannot enter a tile occupied by an enemy hero; if both heroes are heading for the same free tile, movement stops and combat begins.                                            | Must     | The server resolves the collision, does not record two heroes on the same tile, and initiates auto-resolution.                                                    |
| FR-24 | After winning combat against an enemy hero, the winner's movement stops. The player may then issue a continuation of the previously planned route as a new command if they have movement points and the route remains legal. | Must     | The server does not resume the route automatically; continuation requires a new command and revalidation of every step.                                           |

### F. Resources, Heroes, Armies, and Items

| ID    | Requirement                                                                                                                                                           | Priority | Acceptance Criteria                                                                                                                          |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-25 | The match supports Gold and Wood, collected from the map and obtained through daily income. A resource object on the map can be collected only once.                  | Must     | A successful collection increases the appropriate resource and removes or marks the object as depleted; another attempt grants no resource.  |
| FR-26 | Each player may have up to two heroes; each hero has their own army.                                                                                                  | Must     | The server rejects purchases/assignments that exceed the limit; each hero's army is stored separately.                                       |
| FR-27 | Exchanges of units and items between the player's own heroes and between a hero and a garrison use a simple window with `+` and `-` controls.                         | Must     | Exchange changes the state of both sides after server validation; items do not grant stat bonuses in the POC.                                |
| FR-28 | A player may repurchase a hero in their city; the hero appears on the city tile only if that tile is free. Defeated heroes return to the pool available for purchase. | Must     | After defeat, a hero is absent from the map and their army is lost; repurchase is rejected if another hero or object occupies the city tile. |
| FR-29 | Items are collected from the map and can be transferred through exchanges; in the POC, they do not change stats.                                                      | Must     | A collected item goes into the inventory, can be transferred, and does not alter combat parameters.                                          |

### G. Cities, Garrisons, and Recruitment

| ID    | Requirement                                                                                                                                                                                              | Priority | Acceptance Criteria                                                                                                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-30 | Each player starts with one indestructible city occupying one tile; the city has a garrison.                                                                                                             | Must     | The generator creates one city assigned to each player; the city cannot be destroyed.                                                              |
| FR-31 | Units growing in a city go to the garrison; the player may recruit them into the garrison and exchange them with a hero's army through the `+`/`-` window.                                               | Must     | Recruitment does not add units directly to a hero's army; transfer to a hero requires a separate exchange.                                         |
| FR-32 | The city supports limited weekly growth of three unit types.                                                                                                                                             | Must     | Growth counts are limited per cycle and do not exceed the established pool for the city.                                                           |
| FR-33 | When an enemy hero enters the city tile, auto-resolution begins against the garrison; an empty city may be captured immediately. Capturing an enemy city ends the match with a victory for the attacker. | Must     | The server checks the garrison before recognizing capture; after the attacker wins, it sets the end state without waiting for the end of the turn. |

### H. Combat and Match End

| ID    | Requirement                                                                                                               | Priority | Acceptance Criteria                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| FR-34 | The server resolves auto-resolve for hero encounters, neutral monsters, and city garrisons.                               | Must     | The match result is determined by the server, and both clients receive the same outcome.                          |
| FR-35 | A tie in auto-resolution is decided by a random winner.                                                                   | Must     | If the score is equal, the server selects exactly one side as the winner; clients do not roll independently.      |
| FR-36 | A defeated hero disappears from the board, their army is lost, and the hero returns to the pool available for repurchase. | Must     | After a loss, the server removes the army and the hero's position and marks the hero as available in the pool.    |
| FR-37 | The match ends immediately upon capture of an enemy city or upon reaching a fixed turn limit.                             | Must     | When an end condition occurs, the server blocks further actions in the match and announces the winner or draw.    |
| FR-38 | The turn-limit result is based on the sum of the player's resources and units; an identical score means a draw.           | Must     | The server calculates and presents the score for both sides; in the case of an equal total, the result is a draw. |

### I. UI and Error Communication

| ID    | Requirement                                                                                                                                                       | Priority | Acceptance Criteria                                                                                                                                                                     |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-39 | The UI uses a portrait layout and contains the map, lobby, bottom bar for the two heroes and city, a “Ready” control, and an exchange window.                     | Must     | The elements are accessible on a phone screen and allow the corresponding actions without keyboard input.                                                                               |
| FR-40 | The UI shows the player their resources, movement points, readiness, selected object, and the relevant outcome of an action/combat.                               | Must     | After an accepted action, the displayed data matches the state confirmed by the server.                                                                                                 |
| FR-41 | A rejected or impossible action displays a short message rather than failing silently.                                                                            | Must     | Missing movement points, missing resources, an invalid target, and a connection error trigger a concise message; the state is not presented as changed.                                 |
| FR-42 | During a WebSocket disconnection, the UI informs the player that reconnection is in progress and attempts to establish a new connection to the same active match. | Must     | The player sees the reconnection state and the attempt result; after the minute expires, the application does not suggest that an active session continues without server confirmation. |

## 5. Decisions to Be Made Before Implementation

The following values or behaviors were not specified in the interview; they must not be silently assumed during implementation.

1. **Pace and balance:** number of movement points per hero, number of turns in a week, maximum turn limit, and the daily Gold and Wood income.
2. **Map:** layout and number of objects, starting resource/army counts, line-of-sight range, and legal map-generation rules. The map dimensions are approved as 20 × 20.
3. **Units and recruitment:** names/statistics of the three types, weekly growth quantities, recruitment prices, and hero repurchase cost.
4. **Exchange:** exact transfer size for a single `+`/`-` action, stack/item limits, and exchange rules when there are zero movement points.
5. **Action cost:** whether moving one tile and a separate interaction on that tile consume one point each (consistent with the adopted separate-action rule), and whether all types of interactions have the same cost.
6. **Movement conflicts:** the order for resolving commands when more than two heroes target the same tile or object at once; the result of entering a tile already occupied by an opponent.
7. **Combat:** auto-resolution formula, winner losses, hero-versus-neutral-monster outcome, tie-randomization for a draw, and random outcomes for defeated neutral monsters and objects guarded by them.
8. **City:** exact capture condition after combat and what happens to the garrison and city after victory. Repurchase of a hero is permitted only on a free city tile.
9. **Reconnection:** failure to return within one minute ends the match in a draw; restarting the server process creates a new lobby and a new map without permanent session restoration.
10. **Post-match lobby:** a new match always starts from a new lobby and requires both players to confirm readiness again.
11. **Edge cases:** what happens if the server cannot generate a map, the lobby is full, both players lose connection, or the server rejects an unknown/outdated command.

## 6. Technical Notes Outside the Functional Requirements

- The POC may run in an Android browser over HTTP on a local network, in accordance with the adopted technology scope.
- PWA remains a possible deployment form, but full installability and a Service Worker on a phone connecting to a laptop require HTTPS; HTTP over a LAN address is not equivalent to secure `localhost`.
- The server should log technical errors and command rejections in a useful way for POC testing, and the client should show the user a short message without exposing technical details.
