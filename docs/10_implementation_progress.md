# Stage 10 — Implementation Progress

**Purpose:** current state of the work described in `08_execution_plan.md`. A new session should be able to continue from this file alone.  
**Branch:** `feat/poc-implementation`. Only the orchestrator commits.

## Status

| Milestone            | Packages | Status                                                                                 |
| -------------------- | -------- | -------------------------------------------------------------------------------------- |
| M0 — Foundation      | P0–P2    | Done                                                                                   |
| M1 — Room, rules, UI | P3–P8    | Done and reviewed. Open client findings are in the todo list                           |
| M2 — Map, movement   | P9, P12  | Done and reviewed. Open client findings are in the todo list                           |
| M3 — Economy, town   | P10, P13 | Done and reviewed. Open client findings are in the todo list                           |
| M4 — Combat, result  | P11      | Done and reviewed                                                                      |
| M5 — Integration     | P14–P16  | Done, except for the test on two phones. The final review found one blocker, now fixed |

**Scope decisions by the project owner:**

- Only blockers are fixed now. All other findings stay in the todo list below.
- Security is not part of the POC: no work on hostile clients, abuse, or hardening. Fog of War and server authority are game rules and still apply.

**Next step:** the test on two phones, with the checklist in `11_final_report.md`. After that, the todo list below.

## Conventions

- State is never mutated. Rules return `Result<T>` from `apps/server/src/kernel`, which also holds the clock and the random generator.
- `config/balance.ts` holds every balance value. Modules receive the values as parameters and do not import the configuration.
- ESLint enforces the module dependencies from section 2.1 of the plan.

## Decisions made along the way

None of these changes the rules, the protocol, or the scope.

**Synchronization**

- Colyseus 0.18 sends an empty patch to every client when anyone's private view changes, which reveals hidden activity. `suppress-empty-patches.ts` drops those frames.
- Colyseus numbers nested state objects room-wide, so creating one for a player would reveal it to the other. A private view therefore has a fixed shape, with JSON strings for its sections (`WireRoomState` in `packages/shared`).
- The resume token travels as the Colyseus reconnection token in the join handshake (`client.reconnectionToken` on the server, `room.reconnectionToken` as `roomId:token` on the client). It needs no extra message. Colyseus' own reconnection is not used.
- The contract does not tell a client its seat before a match starts. The lobby shows both seats without marking which is "you", and tracks its own readiness from its own commands.
- A combat id is random, because a sequential id would reveal hidden battles.
- A battle between players draws its obstacle layout and its rolls from the match's random sequence. Obstacle layouts are retried up to `battle.maxGenerationAttempts`; a refusal changes nothing.
- Only one battle runs at a time. A further attack waits in `battleQueue` and starts when the running battle ends (FR-002a).
- A waiting battle has no timeout: the level waits for the other player to act, and the match keeps running.
- Two taps on the same battle hex within 400 ms confirm the pending action, as on the map. The Confirm button still works.
- A hero standing in a town cannot retreat, and neither can a town garrison.

**Rules the documents leave open**

- The starting hero stands on its own town tile. A hired hero arrives with full movement.
- After pressing Ready, a player's further commands in that turn are rejected with `PLAYER_READY`.
- A collected, cleared, or defeated object is removed from the map, so the `collected`, `cleared`, and `defeated` flags are always false.
- Entering any tile with an object ends the route, including the player's own town and an item that does not fit in the inventory.
- A diagonal step may pass between two blocked tiles.
- "Two map halves" are the two sides of the diagonal between the other two corners, so each half is the one nearer to a town.
- The turn-limit score counts units in active heroes' armies and in the garrison, not in the recruit pool.
- Attacking an empty town with an empty army is a draw without effect and costs the movement point.
- An exchange that would change nothing is rejected, because an accepted command must change the sender's view.

**Session and protocol**

- Every command based on an older view that fails validation is answered with `STALE_STATE`, also after the match has ended.
- An unknown object and one that belongs to the opponent give the same `ILLEGAL_ACTION`, checked before `PLAYER_READY`.
- `playerCount` is the number of occupied seats, also during a match.
- The next lobby room is created before the result of the old match is shown. The old room becomes private and closes by itself.
- A client may send 30 messages per second. The server remembers the last 2,000 requests of a match for repeated deliveries.
- The client sends one command at a time, pings every 3 s, and stops reconnecting after the 60 s window plus 15 s.

**Combat**

- What a garrison owner sees of the enemy is judged again before each stage of an attack.
- Capturing an undefended town sends only the match result, without a combat report.
- A draw that empties a guard leaves it on the map with an empty army.
- Units of the opponent are always sent in the order of the balance configuration, because the stored order would reveal earlier exchanges.

**Client**

- "Ready" needs a second press within 4 s, because it cannot be withdrawn.
- With a hero selected, a tap on the own town is a move. The bottom bar always selects.

**Tooling**

- `@colyseus/sdk` is a development dependency of the server, for integration tests with real clients. It was already installed for the client. npm 11.6.2 crashed on `npm install`, so the entry was added by hand; `npm ci --dry-run` accepts it.
- `packages/shared` exports types only, enforced by ESLint, because Node runs the built server against its TypeScript source.
- The UI reads prices and limits from the server's balance configuration at build time (`define` in `vite.config.ts`), because the protocol does not carry them.

## Todo

Confirmed findings that are not blockers. The only blocker is fixed: a player who lost the network in the lobby could be locked out of the match that started right after. Paths are relative to `apps/client/src`.

Unfinished, untested work on the points "Leaving the page", "False opened elsewhere", "counts as confirmation", "newer tab", and "Waking the phone" is uncommitted in the worktree `.tmp/client-fixes`, on the local branch `fix/client-review-findings`. It started before the blocker was fixed, and both change `session/game-client.ts`.

**Important**

- [ ] **Leaving the page:** Chrome can keep the old connection alive, in one run for more than 64 s. The opponent still sees "playing", and the 60 s countdown starts late. Close the connection on `pagehide` and return on `pageshow`.
- [ ] **One tap, two actions:** a tap on the map can also press a button of the panel that opens under the finger, such as "×" or "Exchange" (`app/map-input.ts`).
- [ ] **Match result skipped:** dialogs accept presses while they are still invisible, so a stray tap can skip the match result, and a double tap the next battle report (`style.css`, `status-dialog.ts`, `combat-modal.ts`).
- [ ] **Old hints:** messages such as "You have ended your turn" stay after their reason is gone (`features/map/map-interaction.ts`).
- [ ] **False "opened elsewhere":** a connection attempt that timed out can still arrive and replace the newer one. The player must then press "Continue here" (`network/colyseus-gateway.ts`, `session/game-client.ts`).

**Minor**

- [ ] A double tap on Ready in the lobby cancels itself (`features/lobby`).
- [ ] A step of another hero counts as confirmation of a waiting command, so a second press on "Hire" shows an error (`session/app-state.ts`).
- [ ] A finished match in one tab deletes the stored session of a newer tab (`session/game-client.ts`).
- [ ] After a server restart, the message claims that the player did not return in time (`match-status-view-model.ts`).
- [ ] After the end of a match, the HUD says "Not connected" and "Opponent: unknown" (`hud-view-model.ts`).
- [ ] The chosen number of recruits can grow by itself when Gold comes in (`town-view-model.ts`, `ui-controller.ts`).
- [ ] Waking the phone can close a healthy connection, which causes a short reconnect (`network/colyseus-gateway.ts`).
- [ ] The text about long routes sounds as if the hero went on in the next turn (`selection-view-model.ts`).
- [ ] A command that cannot be sent disappears without a message (`ui-controller.ts`, `town-screen.ts`).

**Missing client tests**

- [ ] Gateway: forwarding of state and of the three message types; stopping the ping timer on close.
- [ ] `game-client.ts`: status guards of the buttons and of `send`; the retry between two rooms; reconnecting when only the public phase shows a match.
- [ ] Keeping a route preview while another command waits; reuse of elements in `keyed-list.ts`.
- [ ] Reconnect banner, "Continue here", end texts, resetting the recruit count, closing the exchange form, clearing an old rejection.
- [ ] In a browser: pointer capture, `pointercancel`, `touch-action`, the moving pinch centre, and the camera staying where the player left it.

**Tactical battles**

- [x] Two-phone run, reported by the owner on 2026-12-25: the match works on two phones. The timings for SC-002, SC-003 and SC-006 were not measured, so T043 stays open for them.

## Known problems

- When both players are ready and the turn does not change, a player can conclude that the opponent still has a moving hero. This follows from decision D13.
- Two tabs of the same browser profile share the stored session, so testing with two players on one computer needs two profiles or a private window.
- On the development computer, Chrome often waits several seconds for a WebSocket on the computer's own LAN address, with the built version as well as with Vite. `127.0.0.1` and other clients are not affected. The probable cause is the traffic filter of G DATA Internet Security; this is not proven.
- The user variable `PORT=8080` on that computer moves the server from port 3000 to 8080. Vite follows it.

## Feature 003: hero experience and levels

All tasks in `specs/003-hero-experience-leveling/tasks.md` are done on the branch `claude/hero-experience-leveling-6c9e98`.

**Checks on 2026-12-25**

- Lint, type check, 777 server tests, 320 client tests and the build pass.
- `npm run check` stops at its first step: Prettier rejects two files that this feature does not touch (`.specify/workflows/speckit/workflow.yml` and `specs/002-map-generation/heroes3-rmg-research.md`).
- The integration case "reports a hero fight and a capture to both players" sometimes times out. It also did so once in 12 runs on the commit before the feature.

**Quickstart, manual steps**

Run in two tabs of the built-in browser, with the real client and match engine on a **staged** 20 by 20 map: a neutral group next to the first hero, the enemy hero in sight, 40 experience and 40 militia at the start. A temporary script made the map and is not in the repository. A random match was only started, to check the hero slot and the hero panel. Phones were not used.

1. Neutral win: the result showed 192 experience; the hero went to level 3 with 4 points.
2. Points: two were assigned to damage and two to defense, and the buttons disappeared. Two later points from level 4 stayed unassigned.
3. Battle: both players saw both hero levels. The militia showed damage 4 and defense 3 (base 2 and 1).
4. Retreat: the hero kept 35 militia, walked back two tiles and spent no movement. With 118 hit points lost on both sides, the retreating hero got 94 and the winner 141.
5. Fog of War: the enemy panel on the map showed only the army.

**Behavior to know about**

- One tap assigns a point for good; there is no confirmation.
- A random retreat direction is drawn at most 4 times. A hero with few free neighbours can still stay: with one, in about 59% of retreats.
- The owner of a town may get no `enemyExperience` for the attacker, as `contracts/protocol.md` describes. This is stricter than FR-014.

## Feature 004: game settings in the lobby

All tasks in `specs/004-lobby-game-settings/tasks.md` are done on the branch `claude/game-settings-lobby-tab-123a03`.

**Checks on 2026-12-26**

- `npm run check` (343 client and 940 server tests) and `npm run build` pass.
- A review with fresh context found that a newcomer saw no sign of changed settings on the Players tab; the lobby now says so.
- The two-device steps of `quickstart.md` passed in two browser tabs at phone size against the built server. A start failure was checked over a real socket. Phones were not used.

**Behavior to know about**

- "Cancel ready" sent while the other player changes a setting can show "You are not ready yet".
- The "Settings changed" notice sits below the settings list, so a player scrolled to the top does not see it at once.

## Feature 004: hero equipment and artifacts

All tasks in `specs/004-hero-equipment/tasks.md` are done.

**Checks on 2026-12-26**

- `npm run check` (357 client and 1007 server tests) and `npm run build` pass after merging the match settings.
- The full map settings sweep (`SWEEP_FULL=1`) passes.
- A review with fresh context found one minor display issue, listed below.
- The project owner ran the two-phone scenario of `quickstart.md` against the built server and reported that everything worked.

**Behavior to know about**

- The match setting "Neutral-zone artifacts" (default 8) does not change the two level-1 artifacts of each start zone or the camp rewards.
- After changing boots during a turn, the movement counter can show values such as "9/6": the maximum updates at once, the remaining movement at the next turn.

## Feature 004: unit experience and levels

Tasks T001–T036 and T038 in `specs/004-unit-experience-leveling/tasks.md` are done on the branch `claude/unit-exp-leveling-f35c4a`. T037 is only partly done.

**Checks on 2026-12-26**

- `npm run check` and `npm run build` pass.

**Quickstart, manual steps**

Run on a random match with two players in the built-in browser (dev client and built client, on different origins).

- A new army showed level 0 and 15 XP to next for each stack; the garrison rows too.
- A won camp fight reported 165 experience for the hero and 164 for the units. The militia reached level 1. The 3 archers of the camp reward joined at no experience and lowered the archer average.
- Not walked through: recruiting into veterans, a battle between the two players, and the unit details with a level 3 stack. Automated tests cover the rules behind them.

**Behavior to know about**

- The first won fight can already give level 1.
- Stored unit experience has no cap; the level stops at 3.
