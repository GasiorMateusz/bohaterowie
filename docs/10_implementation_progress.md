# Stage 10 — Implementation Progress

**Purpose:** current state of the work described in `08_execution_plan.md`. A new session should be able to continue from this file alone.  
**Branch:** `feat/poc-implementation`. Only the orchestrator commits.

## Status

| Milestone            | Packages | Status      |
| -------------------- | -------- | ----------- |
| M0 — Foundation      | P0–P2    | Done        |
| M1 — Room, rules, UI | P3–P8    | In progress |
| M2 — Map, movement   | P9, P12  | Not started |
| M3 — Economy, town   | P10, P13 | Not started |
| M4 — Combat, result  | P11      | Not started |
| M5 — Integration     | P14–P16  | Not started |

**Next step:** run Wave 1 in parallel (P3, P5–P8; P4 after P3), then review M1.

## Conventions

- Module signatures were committed as stubs that call `notImplemented`. Replace the stub; keep the signature. A signature change goes through the orchestrator.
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

**Tooling**

- `@colyseus/sdk` is a development dependency of the server, for integration tests with real clients. It was already installed for the client. npm 11.6.2 crashed on `npm install`, so the entry was added by hand; `npm ci --dry-run` accepts it.
- `packages/shared` exports types only, enforced by ESLint, because Node runs the built server against its TypeScript source.
- The UI reads prices and limits from the server's balance configuration at build time (`define` in `vite.config.ts`), because the protocol does not carry them.

## Known problems

None yet.
