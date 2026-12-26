# Stage 8 — Execution Plan for the POC Implementation

**Purpose:** turn `05_implementation_plan.md` into ordered work packages that an orchestrating agent can delegate and verify.  
**Used by:** `09_implementation_agent_prompt.md`.  
**Status:** the project owner approved the decisions in sections 1.1 and 1.2 on 2026-12-24, and the battle values in section 1.3 on 2026-12-25.  
**Precedence:** the decisions in section 1 come first, then document 05, then document 06. Document 05 already includes the decisions; the balance values are only here.

## 1. Decisions

All sections are approved. The rows marked **protocol** affect the contracts, which document 05 already reflects.

### 1.1 Rules

| ID  | Question                                                         | Decision                                                                                                                                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Does weekly growth give free units?                              | No. Growth fills a pool in the town, `Town.availableRecruits` (**protocol**). `town.recruit` pays for units and moves them from the pool to the garrison. The pool holds at most two weeks of growth. A unit type grows only once the town has its building (`town.build`, **protocol**; feature 004-town-buildings). |
| D2  | How does a player get a second hero?                             | Each player has two heroes from the start: one `active`, one `available`. `hero.buyBack` hires the second one for the same price as buying back a defeated hero. Both arrive with no army or items.                                                                                                                   |
| D3  | When is a command stale?                                         | An older `expectedViewVersion` is not rejected on its own (**protocol**). The server validates against current state. If validation fails and the version was old, the error is `STALE_STATE`; otherwise it is the specific error. A version newer than the current one is `INVALID_REQUEST`.                         |
| D4  | Can a route cross undiscovered tiles?                            | Yes. Acceptance checks only what the player knows, so rejection cannot reveal hidden obstacles. An undiscovered obstacle stops the hero when the step is attempted and costs no movement.                                                                                                                             |
| D5  | What if a route is longer than the remaining movement?           | The hero walks as far as the points allow. `INSUFFICIENT_MOVEMENT` applies only at zero points. A hero with an active route rejects a second one with `ILLEGAL_ACTION`.                                                                                                                                               |
| D6  | Who may exchange, and at what cost?                              | Two of the player's heroes on adjacent tiles (including diagonals), or a hero standing on its own town. It costs no movement. Neither side may have an active route.                                                                                                                                                  |
| D7  | `UnitTransfer` has no direction                                  | Add `direction: 'sourceToTarget' \| 'targetToSource'`, as in `ItemTransfer` (**protocol**).                                                                                                                                                                                                                           |
| D8  | Where does the attacker stand after combat?                      | The attacking step always costs its movement point. An attacker that wins enters the tile and stops. On a draw it stays where it was. A defeated hero leaves the board. Between players, the battle decides the outcome first (section 1.3); the consequences here still apply.                                       |
| D9  | Where do dropped items go?                                       | One per tile, starting with the tile where the hero stood, then the nearest tiles that are passable and have no object or other hero. Ties break by row, then column. Items without a tile are destroyed. Items drop before a winning attacker enters, so it can pick one up.                                         |
| D10 | What if a hero defends the town tile?                            | The attacker fights the hero first, then the garrison with its survivors. Both happen in one step. Capture requires winning both and having at least one unit left. A draw at either stage ends the attack. Between players, each stage is a battle (section 1.3).                                                    |
| D11 | Can a hero without units fight?                                  | Its strength is zero. It loses to anything stronger, and draws with another empty army without effect. It cannot capture an empty town; the step is stopped.                                                                                                                                                          |
| D12 | Does the match pause during a disconnect?                        | No. The connected player can keep acting and accepted routes finish. The turn cannot end unless the missing player was already ready. After 60 seconds, the match is a draw.                                                                                                                                          |
| D13 | When exactly does the turn change?                               | When both players are ready and no route is active. Ready cannot be withdrawn during a match. The first turn grants no income. The turn-limit result is calculated when the last turn ends.                                                                                                                           |
| D14 | Which end condition wins if several occur together?              | The first one processed. `ended` is final, and later conditions are ignored.                                                                                                                                                                                                                                          |
| D15 | Shared `phase: 'combat'` reveals the opponent's hidden battles   | Combat resolves within one server step, and `combat` never appears in synchronized state (**protocol**). Participants learn about it from `combat.resolved`. Battles between players are the exception: they last several steps and reach only their two participants (section 1.3).                                  |
| D16 | The lobby and HUD need the opponent's readiness and connection   | Add `seats: { seat, connected, ready }[]` to `PublicRoomState` (**protocol**). `playerView` is absent until a match starts.                                                                                                                                                                                           |
| D17 | What happens to a seat when a player leaves the lobby?           | It is released at once. Resume tokens matter only during a match.                                                                                                                                                                                                                                                     |
| D18 | `MatchResult.reason` has both `draw` and causes that end in draw | Remove `'draw'` from `reason` (**protocol**). `winnerId: null` means a draw, and `reason` states the cause.                                                                                                                                                                                                           |

### 1.2 Balance

All values live in one validated server configuration. They are a starting point for playtesting, not a tuned balance.

| Parameter               | Value                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Match length            | 15 turns; a week is 5 turns, so growth occurs at the start of turns 6 and 11            |
| Movement                | 8 points per hero per turn; one step every 250 ms                                       |
| Vision                  | Radius 4 around the player's own active heroes                                          |
| Starting resources      | 20 Gold, 10 Wood                                                                        |
| Daily income            | 5 Gold, 2 Wood, plus the Townhall Gold                                                  |
| Militia                 | Strength 1; costs 2 Gold                                                                |
| Archer                  | Strength 2; costs 4 Gold and 1 Wood                                                     |
| Knight                  | Strength 5; costs 10 Gold and 2 Wood                                                    |
| Starting hero army      | 10 militia, 3 archers                                                                   |
| Starting garrison       | 5 militia, 2 archers                                                                    |
| Starting recruit pool   | Empty; a town starts without buildings                                                  |
| Hiring or buying a hero | 15 Gold                                                                                 |
| Map objects             | 6 Gold piles (5–10), 4 Wood piles (3–6), 4 camps, 6 neutral groups, 4 items             |
| Camps                   | Guard strength 6–10; reward 5 militia or 3 archers                                      |
| Neutral groups          | Strength 8–20; reward 8 Gold and 4 Wood                                                 |
| Obstacles               | About 15% of tiles; every object and both towns must be reachable                       |
| Town placement          | Random within opposite 5 × 5 corners; objects divided evenly between the two map halves |
| Map generation          | Up to 50 seeds, then an explicit error                                                  |

**Town buildings** (feature 004-town-buildings). A town buys at most one level a day, and a building is never sold or lost.

| Building | Level | Price            | Effect            |
| -------- | ----- | ---------------- | ----------------- |
| Townhall | 1     | 5 Gold           | +1 Gold per day   |
| Townhall | 2     | 7 Gold           | +2 Gold per day   |
| Townhall | 3     | 9 Gold           | +3 Gold per day   |
| Militia  | 1     | 6 Gold, 3 Wood   | 8 militia / week  |
| Militia  | 2     | 10 Gold, 5 Wood  | 12 militia / week |
| Archer   | 1     | 8 Gold, 5 Wood   | 5 archers / week  |
| Archer   | 2     | 12 Gold, 8 Wood  | 8 archers / week  |
| Knight   | 1     | 14 Gold, 8 Wood  | 2 knights / week  |
| Knight   | 2     | 20 Gold, 12 Wood | 3 knights / week  |

Level 1 of a unit building adds half a week of recruits, rounded up, at once. Level 2 only raises the weekly growth. A Townhall level pays from the next day.

**Combat formula (neutral fights only).** Army strength is the sum of `count × unit strength`.

- The stronger side wins and the weaker side loses everything.
- The winner loses `floor(count × 0.8 × weaker / stronger)` from each stack. It therefore always keeps at least one unit.
- On equal strength, each side loses `ceil(count × 0.5)` from each stack. No hero is defeated, no reward is granted, and no town is captured.
- The same formula applies to heroes, garrisons, camp guards, and neutral groups. Units lost by a surviving defender stay lost. Fights between players do not use this formula since feature 001-tactical-combat; see section 1.3.

**Known consequence.** Document 05 scores the turn limit as Gold + Wood + number of units. Because every unit costs at least 2 Gold, recruiting lowers a player's score, so hoarding pays off in a match that reaches the limit. Buildings add nothing to the score either. This plan keeps the rule; reconsider it after the first playtest.

### 1.3 Tactical battles (feature 001-tactical-combat)

Source: `specs/001-tactical-combat/spec.md`. These rules replace automatic resolution for fights between players. Camps and neutral groups keep the combat formula in section 1.2.

**Approved by the project owner.** The battle unit values and battle settings below were approved (`plan.md` open decision 1, task T044). The values live in the `battle` block of `apps/server/src/config/balance.ts`.

| Unit    | Attack | Health | Damage | Defense | Speed | Initiative | Range |
| ------- | ------ | ------ | ------ | ------- | ----- | ---------- | ----- |
| Militia | melee  | 10     | 2      | 1       | 3     | 1          | —     |
| Archer  | ranged | 8      | 3      | 1       | 2     | 2          | 4     |
| Knight  | melee  | 30     | 8      | 4       | 4     | 4          | —     |

Other battle settings: 8 × 8 hexes; about 15% of hexes impassable; Defend adds +1 defense; 10% of strikes miss; 10% are critical hits for 150% damage; round limit 30; up to 50 obstacle layouts are tried before the attack is refused.

Rules in short:

- Each army has one stack per unit type. Initiative runs from level 5 down to 0, and each stack acts once per round.
- Only one battle runs at a time. A further attack waits and starts when the running battle ends. The turn cannot end while a battle runs or waits.
- The heroes in a battle and a besieged town are locked. The world map keeps running for everything else.
- Each side sees the battlefield and the stacks in its battle, and nothing else about the opponent (decision D15).
- A surviving melee stack strikes back once per round. Ranged stacks shoot without moving and draw no strike back.
- Both players see the winner and the losses at the end.
- The consequences in D8 and D10 still apply after a battle.

### 1.4 Map generation (feature 002-map-generation)

Source: `specs/002-map-generation/spec.md`. These values replace the obstacle, town placement and reachability rules in section 1.2 where they differ. The fixed ring layout (four zones, four connections) lives in code; the values below live in the `balance` configuration.

**Approved by the project owner** (task T001). The values are recorded as written in the spec; the owner approved them without changes.

| Parameter                           | Value                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Map size                            | 20 × 20 by default; configurable from 20 to 32                                         |
| Seed limit                          | 100 seeds, then an explicit error and no match                                         |
| Barriers plus inner obstacles       | 25 to 35% of the map together                                                          |
| Start zones                         | Both `grassland`; equal objects, equal rewards, equal passage guards, sizes within 10% |
| Neutral zones                       | `forest` and `swamp`                                                                   |
| Biome movement cost                 | grassland 1, forest 1, swamp 2; passage tiles 1                                        |
| Passage guard strength (per map)    | 22 to 28, one value per map applied to every passage                                   |
| Start-zone neutral group strength   | 8 to 12                                                                                |
| Neutral-zone neutral group strength | 12 to 20                                                                               |
| Start-zone objects                  | 1 Gold pile, 1 Wood pile, 1 camp, 1 neutral group (each start zone)                    |
| Neutral-zone objects                | 2 Gold piles, 1 Wood pile, 1 camp, 2 neutral groups, 2 items (each neutral zone)       |
| Starting hero army                  | 10 militia, 3 archers (13), as in section 1.2                                          |
| Zone relative sizes                 | 1 each (configurable per zone; the value does not matter for the start zones)          |
| Turn and movement limits            | 15 turns; 8 movement points per turn, at every map size                                |

Rules in short:

- Each zone is one connected area. Barriers leave no diagonal gap except through a passage.
- Each connection has exactly one passage tile, occupied by a neutral guard. A beaten passage stays open.
- The server checks every finished map against FR-003 to FR-008 and uses only maps that pass.
- A step costs the movement cost of the tile entered; route previews are calculated by the server over discovered tiles only.

### 1.5 Hero experience and levels (feature 003-hero-experience-leveling)

Source: `specs/003-hero-experience-leveling/spec.md`. **Approved by the project owner** (task T001). Where this section differs from sections 1.2 and 1.3, it applies: a retreating hero is **no longer defeated**.

| Parameter                | Value | Meaning                                                           |
| ------------------------ | ----- | ----------------------------------------------------------------- |
| `levelStep`              | 50    | Level `n` needs `levelStep × n × (n − 1) / 2` experience in total |
| `maxLevel`               | 200   | Experience keeps growing at the cap; the level does not           |
| `pointsPerLevel`         | 2     | Points for damage or defense, per level gained                    |
| `winPercent`             | 120   | Experience per hit point lost in the fight, for the winner        |
| `drawPercent`            | 100   | The same, for each side of a draw (including the round limit)     |
| `retreatPercent`         | 80    | The same, for a retreating hero; any other loser earns 0          |
| `formulaBonusPercent`    | 2     | Army strength per assigned point in formula fights                |
| `retreatMovement`        | 4     | Movement points a retreating hero moves back                      |
| `retreatRerolls`         | 3     | Extra draws when a random retreat direction allows no step        |
| `guardHealthPerStrength` | 10    | Extra lost hit points per strength of a defeated neutral or guard |

The values live in the `heroes` block of `apps/server/src/config/balance.ts`.

Rules in short:

- Every fight counts, both tactical and formula. The hit points lost are those of all units on both sides; the result is rounded down once per fight. A town garrison has no hero and earns nothing.
- A defeated neutral group or camp guard adds its strength bonus on top of its lost units.
- Each point adds 1 damage or 1 defense to every unit of the hero's army. Points are assigned outside a battle, cannot be taken back, and health, speed, initiative and range never change.
- A retreating hero that has units keeps them and stays on the board. Before the next fight it moves back up to 4 movement points along its path, or, if it did not move to the battle, up to 4 steps in a random direction; a direction that allows no step is drawn again, up to 3 times. It stops before the map edge, an impassable tile, a hero or a map object. The retreat does not spend movement.
- A defeated hero keeps its experience, level and points, assigned and unassigned, and has them again when it is bought back. It earns nothing from the fight it lost.
- A player sees their own hero's level, experience and points. The opponent sees hero levels and boosted damage and defense only during a battle between them; experience gained is shown to both participants.

### 1.6 Match settings (feature 004-lobby-game-settings)

Source: `specs/004-lobby-game-settings/spec.md`. **Approved by the project owner** (2026-12-26, by approving the spec and plan). The values in sections 1.2 to 1.5 stay as the defaults. Where this section lets players choose a value, the chosen value applies to that match.

| Setting                      | Default | Allowed               |
| ---------------------------- | ------- | --------------------- |
| Turn limit                   | 15      | 5 to 60               |
| Map size                     | 20 × 20 | 20 × 20 to 32 × 32    |
| Artifacts in neutral zones   | 8       | 0 to 12, even numbers |
| Obstacle share               | 30%     | 25 to 35%             |
| Resource piles               | normal  | low, normal, high     |
| Camps and neutral groups     | normal  | low, normal, high     |
| Guard strength               | normal  | weak, normal, strong  |
| Movement points per turn     | 8       | 4 to 20               |
| Vision radius                | 4       | 2 to 8                |
| Turns per week               | 5       | 2 to 10               |
| Starting Gold, starting Wood | 20, 10  | 0 to 100              |
| Daily Gold, daily Wood       | 5, 2    | 0 to 20               |

The limits live in `apps/server/src/config/match-settings.ts`; the server does not start if a configured default is outside them. Everything else stays owner-only.

Rules in short:

- Either player may change any setting, only in the lobby. A change withdraws both players' readiness, and Ready counts only for the settings that the player has on screen (**protocol**).
- The settings are fixed for the match, are kept from match to match, and return to the defaults when the server restarts.
- Object levels apply to every zone and to both start zones equally: low keeps at most one object of each kind that the zone holds by default, high doubles the count. Totals on the map (low, normal, high): Gold piles 4, 6, 12; Wood piles 4, 4, 8; camps 4, 4, 8; neutral groups 4, 6, 12. Artifacts are split equally between the neutral zones.
- Guard strength multiplies every passage, camp and neutral group strength, and camp and neutral group rewards, by 0.75 (weak) or 1.5 (strong), rounded, never below 1; zero stays zero. These factors and the limits above are to be tuned in playtests.
- The blocked-tile count is clamped to `ceil(area × 25%)..floor(area × 35%)`, so that rounding never leaves the allowed share.
- A neutral zone's contents are drawn again, up to 20 times, until they are worth more than a start zone's.
- If no seed gives a valid map, no match starts, both players stay in the lobby, unready, and are told.

### 1.7 Hero equipment and artifacts (feature 004-hero-equipment)

Source: `specs/004-hero-equipment/spec.md`. **Approved by the project owner** on 2026-12-26. Where this section differs from section 1.2, it applies: items are artifacts, they change statistics, the inventory holds 6, and a default map holds 12 lying artifacts.

| Parameter                      | Value | Meaning                                           |
| ------------------------------ | ----- | ------------------------------------------------- |
| `inventoryLimit`               | 6     | Carried artifacts; worn ones do not count         |
| `map.artifacts.perStartZone`   | 2     | Level-1 artifacts, the same in both start zones   |
| `map.artifacts.perNeutralZone` | 4     | Level-2 artifacts; the match setting changes this |
| `map.artifacts.campPercent`    | 50    | Chance that a neutral-zone camp gives an artifact |

| Slot       | Level 1                   | Level 2                                  | Level 3                                           |
| ---------- | ------------------------- | ---------------------------------------- | ------------------------------------------------- |
| Helmet     | Leather Cap: defense +1   | Horned Helm: damage +2, defense -1       | Crown of Command: damage +2, defense +2, init. +1 |
| Chestplate | Padded Vest: health +2    | Iron Cuirass: defense +2, speed -1       | Dragon Cuirass: defense +3, health +5             |
| Trousers   | Scout Breeches: init. +1  | Chain Leggings: health +4, initiative -1 | Giant's Greaves: health +8, damage +1             |
| Boots      | Worn Boots: movement +1   | Striders: movement +2, defense -1        | Winged Boots: movement +3, speed +1               |
| Left arm   | Wooden Shield: defense +1 | Tower Shield: defense +3, damage -1      | Aegis: defense +3, health +3                      |
| Right arm  | Short Sword: damage +1    | Battle Axe: damage +3, defense -1        | Sunblade: damage +3, speed +1                     |

The catalogue is `artifacts` in `apps/server/src/config/balance.ts`.

Rules in short:

- A hero has six slots (helmet, chestplate, trousers, boots, left arm, right arm). Only worn artifacts have an effect. A collected artifact goes to the inventory.
- Damage, defense, health, speed and initiative changes apply to every unit of the army; movement applies to the hero and takes effect at the next renewal. Damage, health, speed and movement never fall below 1, defense and initiative never below 0, initiative never above 5.
- Formula fights count only damage and defense changes, at the rate of level points.
- A neutral-zone camp gives either units or one level-3 artifact. An artifact that does not fit stays on the camp's tile.
- A defeated hero drops worn and carried artifacts. Only carried artifacts can be exchanged; garrisons hold none.
- A player sees their own equipment. For an artifact on a visible tile they see name, slot and level but no changes (a display rule). The opponent learns nothing about equipment except the unit values during a battle.

### 1.8 Unit experience and levels (feature 004-unit-experience-leveling)

Source: `specs/004-unit-experience-leveling/spec.md`. The level boosts, the averaging of merged stacks and the formula effect were **chosen by the project owner**; the thresholds are proposals that the owner may tune.

| Level | Experience per unit | Boost in tactical battles (total) | Formula strength |
| ----- | ------------------- | --------------------------------- | ---------------- |
| 1     | 15                  | +1 defense                        | +10%             |
| 2     | 45                  | +1 defense, +1 damage             | +20%             |
| 3     | 105                 | +1 defense, +2 damage, +1 speed   | +30%             |

The values live in the `unitExperience` block of `apps/server/src/config/balance.ts`.

Rules in short:

- After every fight the surviving units of a side share the amount that the hero rules give that side (section 1.5), split equally per unit and rounded down per stack. The hero still gets the full amount.
- A town garrison earns by the same rules. Neutral groups and camp guards earn nothing and have no levels.
- A stack keeps one total; its level follows from the average per unit. Lost and transferred units take their share with them; merged stacks add their totals.
- Stored experience has no cap; the level stops at 3.
- The opponent never gets experience totals. Levels and boosted values are shown only during a battle between the two players.

## 2. Technical design to commit first

### 2.1 Where state and rules live

Each domain module owns its part of the state and the pure functions that change it. A thin application layer, `apps/server/src/application/match/`, holds the complete `GameState` and coordinates actions that span modules. It adds no rules of its own.

| Module       | May depend on       | Provides                                                                         |
| ------------ | ------------------- | -------------------------------------------------------------------------------- |
| `economy`    | none                | Resource balances, costs, income                                                 |
| `heroes`     | none                | Armies, inventory, hero status, unit and item transfer                           |
| `world`      | none                | Map generation, paths, step checks, positions, map objects, visibility           |
| `combat`     | `heroes`            | Strength, losses, outcome                                                        |
| `settlement` | `heroes`, `economy` | Garrison, recruit pool, growth, recruitment, hero hiring                         |
| `turns`      | none                | Match readiness, turn and week counters, turn limit                              |
| `session`    | none                | Seats, lobby readiness, resume tokens, disconnect deadlines                      |
| Application  | all modules         | Command execution, movement tick, turn change, match end, per-player projections |
| Transport    | application, shared | Colyseus room, input validation, idempotency, Schema mapping                     |

- Time and randomness are injected. Tests advance a manual clock and use fixed seeds.
- A command either returns a complete new result or an error. It must not partly modify state before failing.
- Projection to `PlayerView` is a pure function, tested without Colyseus.

### 2.2 Transport risks

These were checked against the installed `colyseus` 0.18.12 and its packages:

1. **Extra rooms.** The matchmaker exposes `create` and `joinOrCreate` to clients by default, so a third device can open its own room. The server should create the single room itself and restrict `matchMaker.controller.exposedMethods`.
2. **A full room blocks its own players.** A room at `maxClients` locks, and joining a locked room by ID fails. After a Wi-Fi drop, the server can take several seconds to notice the dead socket, and the returning player would be refused. Count seats in `session` rather than relying on `maxClients = 2`, and let a valid token replace the old connection.
3. **A free socket is not a free seat.** During a match, a client without a valid token must be refused even while a player is disconnected.
4. **The next match.** When a match ends, create a new room for new joins. The old room remains only so that players can read the result.
5. **WebSocket through Vite.** The SDK connects to `/{processId}/{roomId}`, but the proxy forwards only `/health` and `/matchmake`. Joining must work through port 5173.
6. **Per-player filtering.** Give each client a `StateView` that contains only its own `PlayerView`. Update it only when the projection changes. Test the bytes or decoded state received by each client.
7. **Production start.** `packages/shared` exports TypeScript source. If it gains runtime values, confirm that `npm start` still works after a build.

## 3. Work packages

Packages in the same wave can run in parallel. A wave starts when everything it depends on is committed.

### Wave 0 — Foundation (M0), orchestrator only

| ID  | Work                                                                                                                | Done when                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| P0  | Confirm that documents 05 and 06 match section 1; create the branch and progress log                                | No contradictions remain                                                |
| P1  | Shared contracts, state types, module signatures, balance configuration, injected clock and random generator        | Everything type-checks and the configuration rejects invalid values     |
| P2  | ESLint rule against private imports between modules; Vite proxy fix; integration test harness with two real clients | A deliberate violation fails lint; a test joins a room on a random port |

### Wave 1 — Room and independent rules (M1, start of M2)

| ID  | Owner                  | Work                                                                                     | Depends on | Key edge cases                                                                      |
| --- | ---------------------- | ---------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------- |
| P3  | Session and turns      | Seats, readiness, tokens, deadlines, turn and week counters                              | P1         | Return at 59 s and 61 s; both players ready together; stale token                   |
| P4  | Protocol and transport | Single room, join and resume, command envelope, idempotency, public state                | P1–P3      | Third device; dead old socket; repeated `requestId` with the same and other payload |
| P5  | World                  | Generation, paths, step checks, visibility, map objects                                  | P1         | Unreachable object; hidden obstacle; map edges; leaving line of sight               |
| P6  | Combat                 | Strength, losses, outcomes                                                               | P1         | Equal strength; empty armies; single unit; rounding                                 |
| P7  | Economy and settlement | Resources, armies, inventory, recruitment, growth, hiring, exchange                      | P1         | Insufficient funds; full inventory; pool cap; exchange that fails on its last item  |
| P8  | Client                 | Lobby, connection adapter, session storage, view store, map rendering from fixture views | P1         | Refresh; rejected resume; view replaced while a preview is open                     |

P4 starts after P3; the other packages do not wait for each other. **M1 gate:** two clients join, a third is refused, and a reconnect returns to the same seat.

### Wave 2 — Playable match on the server (M2–M4)

One agent, the owner of protocol and transport, builds these in order because they share the application layer.

| ID  | Milestone | Work                                                                                 | Depends on | Key edge cases                                                                                    |
| --- | --------- | ------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------- |
| P9  | M2        | Match creation, movement tick, `PlayerView` projection and synchronization           | P4, P5     | Two heroes entering one tile; blocked swap; hidden movement causes no update for the other player |
| P10 | M3        | Pickups, income, growth, recruitment, hiring, exchange, turn change                  | P7, P9     | Rejection leaves state identical; turn change waits for routes; income granted once               |
| P11 | M4        | Camps, neutral groups, hero combat, town capture, item drops, turn limit, disconnect | P6, P10    | Hero plus garrison defense; competing end conditions; combat outside the other player's vision    |

Meanwhile, the client agent continues against the committed contract:

| ID  | Work                                                                                       | Depends on |
| --- | ------------------------------------------------------------------------------------------ | ---------- |
| P12 | Pan, pinch zoom, selection, two-tap movement, route preview, fog                           | P8         |
| P13 | HUD, town panel, exchange modal, combat result, match end, reconnect banner, error message | P8         |

### Wave 3 — Integration and acceptance (M5)

| ID  | Owner        | Work                                                                                       | Depends on |
| --- | ------------ | ------------------------------------------------------------------------------------------ | ---------- |
| P14 | Orchestrator | Connect the client to the live server; run a full match with two real Colyseus clients     | P11–P13    |
| P15 | Reviewer     | Final review of hidden information, atomicity, exactly-once effects, races, and reconnects | P14        |
| P16 | Orchestrator | Fixes, README update, phone test checklist, final report                                   | P15        |

## 4. Quality gates

Every milestone requires all of the following:

1. Tests cover its completion criterion and would fail if the behavior broke.
2. The orchestrator has run `npm run check` and `npm run build` successfully.
3. A reviewer with fresh context has compared the diff with the plan, and confirmed problems are fixed.
4. The work is committed and the progress log is current.

## 5. How the completion criteria are proven

| Criterion in document 05              | Automated proof                                                                    | Phone test |
| ------------------------------------- | ---------------------------------------------------------------------------------- | ---------- |
| 1. Third device refused               | Integration: third client using `join`, `joinOrCreate`, `create`, and `joinById`   | Yes        |
| 2. One match on the same map          | Integration: simultaneous readiness, one match ID                                  | Yes        |
| 3. Rejection changes nothing          | Unit: state before and after every rejected command type                           | No         |
| 4. Each step validated                | Unit: path, collision, object, and diagonal cost                                   | Yes        |
| 5. Update within 1 second             | Integration: measured delivery time on localhost                                   | Yes        |
| 6. No hidden data                     | Unit on projections; integration on data received by each client                   | No         |
| 7. Consistent combat and result       | Integration: both clients compare messages                                         | Yes        |
| 8. Reconnect within 60 seconds        | Integration with an injected clock: before and after the limit, with a dead socket | Yes        |
| 9. Atomic actions                     | Unit: failed exchange, recruitment, and hiring                                     | No         |
| 10. Fresh lobby and map after a match | Integration: second match has a new ID and seed, and needs new readiness           | Yes        |
