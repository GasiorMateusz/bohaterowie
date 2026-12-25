# Implementation Plan: Zone-Based Map Generation

**Branch**: `002-map-generation` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-map-generation/spec.md`

## Summary

Replace the current scattered-obstacle generator with a zone-based one. The server builds each map from a fixed ring layout of four zones (two start, two neutral). Zones are carved from the seed, separated by barriers, and joined by one guarded passage per connection. Each map is checked against FR-003 to FR-008 before use, and seeds that fail are retried up to the configured limit (100). Terrain biomes get movement costs, so a step costs the movement cost of the tile entered. The server also answers route-preview requests with the cheapest known route and its cost; the client only displays the result.

The current generator lives in `apps/server/src/modules/world/generation/` and is already split into small files (armies, map objects, reachability, random choice, rules). The plan extends that structure rather than replacing it.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js >= 22.18 (`package.json` engines)

**Primary Dependencies**: Existing only: Express 5, Colyseus 0.18 (server); Vite, Phaser 3 (client); `@heroes/shared` workspace. No new dependencies are planned.

**Storage**: None. Match state is kept in RAM (POC constraint). The generated map is part of that RAM state.

**Testing**: Vitest (`npm test` per workspace, `npm run check` for cross-cutting changes). Domain tests run deterministically with the seeded RNG from `apps/server/src/kernel/random.ts`.

**Target Platform**: Node.js server on a LAN; browser client on a phone (Vite + Phaser).

**Project Type**: Two-player mobile web game POC, npm monorepo, modular monolith (server, client, `packages/shared`).

**Performance Goals**: A match starts within 1 s of both players being ready (SC-004). At the default configuration at least 999 of 1,000 seeds produce a valid map within the seed limit (SC-003). Route preview answers within a single request-response.

**Constraints**:

- Server authority; the client never decides routes or costs.
- No information about undiscovered tiles, zones, or guards leaves the server; the seed never leaves the server (FR-014).
- Layout values, map size (20 to 32), biome costs, guard ranges, and seed limit live in one validated balance config (FR-013).
- Zone count and connections are fixed in code (Clarifications, Q1).
- Movement per turn stays 8; turn limit stays 15 at every size.
- The protocol change (route preview) must update `packages/shared`, the server, the client, and tests together.

**Scale/Scope**: One fixed layout, four zones, four connections, two towns. Map sizes 20 × 20 to 32 × 32. Object totals unchanged.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                                   | Status                   | Notes                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Server authority and hidden information  | PASS                     | Route calculation, costs and map validation stay on the server. Route preview returns only over discovered tiles, so it leaks nothing (FR-014, FR-017). The seed is not sent.                                                                                                                         |
| II. Modular monolith with public APIs       | PASS                     | Work stays inside the `world` module (`generation/`, movement, pathing) plus the existing `application/match` use case for route preview. No new module or layer. A new route-preview use case is justified because it combines world data with visibility.                                           |
| III. Single responsibility, smallest change | PASS                     | Existing generation files are split by responsibility. New code adds one file per concern (zone layout, barriers, passages, fairness check, route search) instead of growing `generate-world.ts`.                                                                                                     |
| IV. Tested behavior                         | PASS (planned)           | Each FR gets a deterministic test; SC-001/SC-002 get a seeded batch test with a fixed sample count in CI.                                                                                                                                                                                             |
| V. Strict types and explicit errors         | PASS (planned)           | Invalid layouts fail at startup with a named problem (User Story 5, AC 3). No silent fallback when 100 seeds fail: an explicit error.                                                                                                                                                                 |
| POC constraints                             | NEEDS OWNER CONFIRMATION | Spec changes the reachability rule, obstacle share, town placement, and adds a protocol command. Clarifications record owner agreement for the protocol change and the seed limit. `docs/08_execution_plan.md` section 1 must be updated with the approved values before implementation (Governance). |
| Documentation                               | PLANNED                  | `docs/08_execution_plan.md`, `docs/05_implementation_plan.md`, `docs/06_codebase_tooling_and_ai_instructions.md` need updates for the new rules and config fields (AGENTS.md "Changes").                                                                                                              |

**Gate result**: PASS, with one owner action before coding: update section 1 of `docs/08_execution_plan.md` (the spec already lists the changed rules).

## Project Structure

### Documentation (this feature)

```text
specs/002-map-generation/
├── spec.md
├── plan.md                  # this file
├── research.md              # Phase 0
├── data-model.md            # Phase 1
├── quickstart.md            # Phase 1
├── contracts/
│   └── route-preview.md     # Phase 1: protocol addition
├── heroes3-rmg-research.md
├── checklists/
└── tasks.md                 # created by /speckit-tasks, not here
```

### Source Code (repository root)

```text
apps/server/src/
├── config/
│   ├── balance.ts                  # MapBalance: add layout, map size range, biome costs, guard ranges
│   └── validate-balance.ts         # validate layout and ranges; refuse start with a named problem
├── modules/world/
│   ├── model.ts                    # Tile gets biome and movement cost
│   ├── movement.ts                 # step cost = entered tile cost; hero stops when points are short
│   ├── route-search.ts             # NEW: cheapest route over known tiles (weighted search)
│   ├── index.ts                    # public API: add route search and preview types
│   └── generation/
│       ├── generate-world.ts       # orchestrates seeds, retries, final check
│       ├── layout.ts               # NEW: built-in ring layout (zones, connections) in code
│       ├── zone-carving.ts         # NEW: grow zones from seeds to target sizes, one connected area each
│       ├── barriers.ts             # NEW: barrier tiles on zone borders, no diagonal gaps (FR-004)
│       ├── passages.ts             # NEW: one-tile passage per connection, not touching a third zone
│       ├── guards.ts               # NEW: one strength per map from configured range (FR-006)
│       ├── fairness-check.ts       # NEW: final check of FR-003 to FR-008 (FR-010)
│       ├── map-objects.ts          # place objects per zone, not in passages or barriers
│       ├── map-rules.ts            # derives generation rules from balance
│       ├── armies.ts               # existing: guard strength lookups
│       ├── reachability.ts         # existing: reuse for FR-007 checks
│       └── random-choice.ts        # existing
├── application/match/
│   ├── create-match.ts             # pass map size and layout values into generation
│   └── preview-route.ts            # NEW: use case; calls world route search with the player's view
└── transport/colyseus/             # map route-preview request and response to the protocol

packages/shared/src/protocol/
├── client-to-server/commands.ts    # add hero.previewRoute command
└── server-to-client/messages.ts    # add route.preview message (requester only)
    common/player-view.ts           # TileView gets movementCost? for discovered tiles

apps/client/src/
├── features/map/pathfinding.ts     # remove local cost assumption; display server route only
├── features/map/map-drawing.ts     # draw biome look per terrain
├── features/map/map-interaction.ts # request preview, show cost, confirm
└── network/                        # send preview request, receive response
```

**Structure Decision**: Keep everything in the existing `world` module and its `generation/` folder. Generation steps are separate files because each has its own rule set and reason to change (layout, carving, barriers, passages, guards, final check). Route search is a separate file because it is a different algorithm from movement and generation. The only new use case is `preview-route`, because it combines the world with a player's visibility, which is the application layer's job. No new module, package, or dependency is added.

## Phases and Work Order

1. **Config and shared contract first.** Add layout/size/biome/guard fields to balance with validation (User Story 5). Add `movementCost` to discovered tile view and the `hero.previewRoute` / `route.preview` contract. Tests: validation edge cases (impossible layout names the problem; size 19 and 33 rejected).
2. **Movement cost.** Step cost = entered tile cost, diagonal included; refusal when points are short; unchanged behavior at all-1 costs (regression). Tests from User Story 4, AC 1 and 2.
3. **Route search over known tiles.** Weighted search that uses only discovered tiles, returns cheapest route and total cost; undiscovered tiles never change accept/reject (FR-017). Tests: two routes, lowest cost wins; route blocked by undiscovered tile is not offered.
4. **Preview use case and protocol.** Wire `hero.previewRoute` through `application/match` and Colyseus transport; client displays the result. Tests: integration test that the response contains no tile the player has not discovered.
5. **Layout, zone carving, barriers, passages.** Build the ring layout; carve zones; barriers with no diagonal gaps; one passage per connection. Tests: SC-001 on a seeded batch; edge cases (corner-only contact, passage touching third zone).
6. **Objects, guards and fairness.** Per-zone object placement; guard draw per map; FR-008 equality; final check and retry up to 100 seeds with explicit error. Tests: SC-002 and SC-003 on seeded batches; fixed-seed regression vectors.
7. **Biomes on the client.** Biome-specific drawing for discovered tiles (User Story 5, AC 1). Tests: view-model tests in the existing `map-drawing` test style.
8. **Docs and checks.** Update docs listed in Constitution Check; run `npm run check`; run `npm run build` (config changes); manual phone test for SC-007.

Steps 1 to 4 are server/protocol and can be reviewed before the generator work in steps 5 and 6.

## Risks

- **Retry budget (SC-003):** 999 of 1,000 seeds must succeed. Measure the success rate with a seeded batch before tuning; if it is low, adjust carving targets, not the checks.
- **Route preview and fog:** the preview must use only the requesting player's view. Test it explicitly.
- **Guard strength tuning:** ranges in the spec are proposals to tune in playtests (Assumptions); keep them in config.

## Complexity Tracking

No constitution violations requiring justification. The one approval needed (docs/08 section 1 update and owner sign-off on the protocol addition) is an action, not a violation; the spec's Clarifications already record the owner's agreement to both.
