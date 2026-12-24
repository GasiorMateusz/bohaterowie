# Stage 10 — Implementation Progress

**Purpose:** current state of the work described in `08_execution_plan.md`. A new session should be able to continue from this file alone.  
**Branch:** `feat/poc-implementation`. Only the orchestrator commits.

## Status

| Milestone            | Packages | Status                                                                              |
| -------------------- | -------- | ----------------------------------------------------------------------------------- |
| M0 — Foundation      | P0–P2    | Done                                                                                |
| M1 — Room, rules, UI | P3–P8    | Server done and reviewed. Client committed, review in progress                      |
| M2 — Map, movement   | P9, P12  | Server done and reviewed. Client committed, review in progress                      |
| M3 — Economy, town   | P10, P13 | Server done and reviewed. Client committed, review in progress                      |
| M4 — Combat, result  | P11      | Committed, review in progress                                                       |
| M5 — Integration     | P14–P16  | P14: full matches played with two headless phones (capture, turn limit, disconnect) |

**Next step:** fix what the client review and the M4 review confirm, make the client close its connection when the page is left, repeat the live matches, then the final review (P15).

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

## Known problems

- **Being fixed:** after a player leaves the page, Chrome can keep the old connection alive for a while. The opponent then sees "playing", and the 60 s countdown starts late.
- When both players are ready and the turn does not change, a player can conclude that the opponent still has a moving hero. This follows from decision D13.
- Two tabs of the same browser profile share the stored session, so testing with two players on one computer needs two profiles or a private window.
