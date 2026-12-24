# POC Specification: Mobile Turn-Based Game in the _Heroes III_ Style (Parallel Turns)

## 1. Goal and General Assumptions

- **Format:** Mobile game for **2 Android phones**, launched in the browser over **HTTP on a local network (Wi-Fi / hotspot)**.
- **Hosting:** Local server run on a **laptop**.
- **Screen orientation:** **Portrait**.
- **Target match duration:** 20–30 minutes (turn limit in the POC).
- **Lobby:** The simplest possible lobby at startup.
- **Disconnection / refresh handling:** Reconnect to the current active match after the WebSocket is closed. Session state is not permanent; restarting the server creates a new match from a new lobby.

---

## 2. Architecture and Technology (POC Recommendation)

- **Network model:** **Server-Authoritative** server over **WebSockets**.
- **Backend:** **Node.js + TypeScript + Express** with a single lobby and minimal REST/WebSocket support.
- **Frontend:** PWA in the Android browser with **TypeScript + Phaser 3** — 2D rendering and touch handling (pan/drag on the map and taps).
- **Communication:** The client sends intentions (for example, selecting a route target, confirming movement, exchanging units, or clicking “Ready”). The server verifies movement legality, resolves collisions, and updates both players' state live.

---

## 3. Turn Structure and Parallelism

- **Turn system with parallel movement:**
  - Each hero has a defined number of **movement points (steps)** per turn.
  - Both players and all of their heroes execute movement **in parallel** during the same turn.
- **End of turn:** A turn ends when **both players click the “Ready” button**.
- **Time cycle (day / week):**
  - **Resource** growth occurs **each day** (each turn).
  - Unit growth in cities occurs **each week** (a cycle of several turns).

---

## 4. Map, Camera, and Fog of War

- **Map generation:** Simple random-tile generation on a 20 × 20 map (obstacles, resources, camps, items, neutral monsters, and 2 starting cities).
- **Camera:** The map is larger than the screen and is **moved with a finger (pan/drag)** without automatically centering on the hero.
- **Fog of War:**
  - Discovered terrain remains **permanently revealed**.
  - **Enemy heroes** are visible **only while** they are currently within the sight range of your heroes (outside that range, their position is not shown on discovered terrain).

---

## 5. Controls and Movement Mechanics

- **Switching units/objects:** Both methods are available:
  - Tap the hero or city directly on the map.
  - Select from the list/avatars at the bottom of the screen (separate icons for 2 heroes and the city).
- **Two-stage tile movement:**
  1. **First tap on a tile:** Preview/select the path that the selected hero will take.
  2. **Second tap:** Execute the movement.
- **Animation and movement interruption:**
  - The hero moves tile by tile on the server with a short animation.
  - If the route crosses an **item, resource, camp, allied hero, enemy, or city**, movement is **interrupted** and the corresponding action is performed.
- **Two-player collision:** When heroes meet, movement is interrupted and an immediate action occurs (combat / auto-resolution).

---

## 6. Heroes, Armies, and Equipment

- **Hero limit:** Each player may have a maximum of **2 heroes** at the same time.
- **Separate armies:** Each hero has their own separate army (there is no shared pool for each player).
- **Units:** **3 simple unit types**.
- **Equipment (POC stage 1):** Simple items placed on the map, for now **without effects on stats** (bonus logic is reserved for the next POC stage).
- **Exchange between your heroes:** When one hero interacts with another allied hero, a **simple exchange screen with `+` / `-` buttons** opens (transfer of units and items).
- **Defeated hero:** After losing a battle, the hero **disappears from the board** (they can later be repurchased in the city).

---

## 7. Cities, Resources, and Recruitment

- **Number of cities:** Each player starts with **1 city** (occupying **1 tile**).
- **Indestructibility and capture:** Cities are indestructible, but **capturing the enemy city ends the match**.
- **Hero repurchase:** A lost hero can be repurchased in the city only if their tile is free; an occupied tile rejects the action.
- **Resources (2 types in the POC):** Collected from the map and received through daily growth (for example, Gold + a second resource for recruitment/movement).
- **Garrison and recruitment:**
  - Units in the city have **limited weekly growth**.
  - Recruited units go to the **city garrison** (exchange with a hero through the same `+` / `-` window after entering the city tile).
- **City defense:** Entering the enemy's city tile triggers **auto-resolution against the city garrison** (empty city = immediate capture and victory).

---

## 8. Combat (Auto-resolution)

- **POC stage 1:** The simplest possible **auto-resolution** (for example, comparing unit strength/count plus an optional random element)—detailed balance and unit-type bonuses are left for the next POC stage.
- Applies to encounters:
  - hero versus hero,
  - hero versus neutral monsters (guarding resources/camps),
  - hero versus city garrison.

---

## 9. Game-End Conditions

The match ends in one of three cases:

1. **Capture of the enemy city** (immediate victory for the captor).
2. **Reaching the turn limit** — the player with the greater **sum of resources + sum of units** wins.
3. **Loss of the WebSocket connection for more than 60 seconds** — the match ends in **a draw**.

After every completed match, the server creates a new lobby with a new map. Player readiness is not carried over, and both players must click “Ready” again.

---

## 10. Outside the Scope of POC Stage 1 (for Later Iterations)

- Advanced combat balance and counters among the 3 unit types.
- The effect of items/equipment on hero and army stats.
- Final graphics in the _Heroes III_ style (in the POC: simple colors/icons/greyboxing).
- Expanded city and building screens.
