# Tasks: Zone-Based Map Generation

**Input**: Design documents from `specs/002-map-generation/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/route-preview.md, quickstart.md

**Tests**: Included. The plan and the constitution (Principle IV) require a deterministic test for every new behavior, and SC-001 to SC-003 are measured on seeded batches.

**Organization**: Tasks are grouped by user story (spec.md priorities P1 to P5) so each story can be implemented and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1 to US5)
- Field citations refer to `data-model.md` as `Entity.field`

---

## Phase 1: Setup

**Purpose**: Owner-approved values must exist before any rule changes in code (plan.md, Constitution Check).

- [x] T001 Owner gate: record the approved values (layout sizes, biome costs, guard ranges, map size 20 to 32 with default 20, seed limit 100, barrier plus inner obstacle share 25 to 35%) in section 1 of `docs/08_execution_plan.md`. No coding task starts before this is done.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Balance values and the extended tile model that every story uses. MUST complete before any user story.

**CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T002 Extend `MapBalance` in `apps/server/src/config/balance.ts` with the layout values: zone `relativeSize` and `biome` per zone, the biome table (`grassland` 1, `forest` 1, `swamp` 2 movement cost; passage cost 1), the map size (default 20), the seed limit (100), and the guard strength ranges (passages 22 to 28, start zones 8 to 12, neutral zones 12 to 20). Constrained fields: `Biome.id` (enum `grassland` | `forest` | `swamp`), `Biome.movementCost` (number, per data-model.md), `Zone.relativeSize`. The zone count and connections stay in code and are not added to balance (FR-013).
- [ ] T003 Validate the new values in `apps/server/src/config/validate-balance.ts`: map size within 20 to 32, seed limit a positive integer, every `Biome.movementCost` a positive integer, every guard range with min at most max, exactly four zones and four connections from the built-in layout, no direct adjacency between the two start zones (`MapLayout` validation rule in data-model.md), and sizes that leave 25 to 35% of the map for barriers plus inner obstacles. Each error names the offending field or layout problem. Depends on T002.
- [ ] T004 [P] Extend `Tile` in `apps/server/src/modules/world/model.ts` with `zoneId`, `biome`, and `movementCost`. Barrier tiles have `null` for all three. Constrained fields: `Tile.zoneId` (null for barriers), `Tile.biome` (null for barriers), `Tile.movementCost` (derived from biome, null when impassable), per data-model.md.
- [ ] T005 Add validation tests in `apps/server/src/config/validate-balance.test.ts`: map size 19 and 33 are rejected; a layout with adjacent start zones is rejected; an impossible layout error names the problem; a guard range with min above max is rejected; the default configuration is accepted. Depends on T003.
- [ ] T006 [P] Add a test in `apps/server/src/modules/world/model.test.ts` that a barrier tile has `null` for `Tile.zoneId`, `Tile.biome`, and `Tile.movementCost`, and that a zone tile carries its biome's movement cost. Depends on T004.

**Checkpoint**: Balance values are validated and the tile model carries zone, biome, and cost.

---

## Phase 3: User Story 1 - Play on a map divided into zones (Priority: P1) MVP

**Goal**: The server builds a map from the fixed ring layout: zones separated by barriers, one passage per connection, and the two towns in different start zones.

**Independent Test**: Generate maps and check zones, barriers, and passages; no move between zones is possible except through a passage; the same seed gives the same map and different seeds differ.

### Tests for User Story 1

- [ ] T007 [P] [US1] Add `apps/server/src/modules/world/generation/layout.test.ts`: the built-in ring has four zones (two start, two neutral) and four connections in the order start A to neutral 1 to start B to neutral 2 to start A, with no start-to-start connection. Covers `MapLayout.zones` and `MapLayout.connections`.
- [ ] T008 [P] [US1] Add `apps/server/src/modules/world/generation/barriers.test.ts`: barrier tiles leave no diagonal way between zones, including the edge case where two barrier tiles touch only at a corner.
- [ ] T009 [P] [US1] Add `apps/server/src/modules/world/generation/passages.test.ts`: each connection yields exactly one passage tile on the shared border, and that tile touches no third zone. Covers `Passage.coord` and `Passage.connectionId`.
- [ ] T010 [P] [US1] Extend `apps/server/src/modules/world/generation/generate-world.test.ts`: the same seed and configuration produce identical maps; different seeds differ in zone borders and passage positions (US1 AC 3 and 4).
- [ ] T011 [P] [US1] Add `apps/server/src/modules/world/generation/zone-batch.test.ts`: over a fixed seeded batch of 1,000 maps, no move between zones happens outside a passage (SC-001), using the same neighbor rule as movement.

### Implementation for User Story 1

- [ ] T012 [US1] Create `apps/server/src/modules/world/generation/layout.ts`: the fixed ring layout table with zone ids, roles, biomes (both start zones `grassland`; neutral zones `forest` and `swamp`), relative sizes from balance, and the contents counts from spec Assumptions. Covers `MapLayout.zones`, `MapLayout.connections`, `Zone.role`, `Zone.biome`, `Zone.relativeSize`, `Zone.contents`.
- [ ] T013 [US1] Create `apps/server/src/modules/world/generation/zone-carving.ts`: grow each zone from a seeded start point to its target size using `random-choice.ts`, so that each zone is one connected area. Covers `Zone.relativeSize` and the Zone connectivity invariant. Depends on T012.
- [ ] T014 [US1] Create `apps/server/src/modules/world/generation/barriers.ts`: mark every non-zone tile that touches two zones (orthogonally or diagonally) as a barrier, and leave no diagonal gap between zones except through a passage (FR-004). Uses `Tile.zoneId`. Depends on T013.
- [ ] T015 [US1] Create `apps/server/src/modules/world/generation/passages.ts`: choose one border tile per connection that touches no third zone and does not let a hero slip past the guard position; set `Passage.coord` and `Passage.connectionId`. Depends on T014.
- [ ] T016 [US1] Update `apps/server/src/modules/world/generation/generate-world.ts` to orchestrate carving, barriers, and passages; set `Tile.zoneId`, `Tile.biome`, and `Tile.movementCost` from each zone's biome; and derive generation rules through `map-rules.ts`. Seed retries are added in US3 (T032). Depends on T015.

**Checkpoint**: User Story 1 is fully functional: maps have zones, barriers, and passages, and the batch test SC-001 passes.

---

## Phase 4: User Story 2 - Break through a guarded passage (Priority: P2)

**Goal**: Each passage holds a neutral guard of one strength per map. Beating it opens the passage for both players.

**Independent Test**: Send a weak army and then a strong army into a passage; confirm the fight, the blocked detour, and the opened passage.

### Tests for User Story 2

- [ ] T017 [P] [US2] Add `apps/server/src/modules/world/generation/guards.test.ts`: one strength is drawn per map from the passage range and applied to every connection (FR-006); for the same configuration every passage guard is stronger than every start-zone guard (US2 AC 4).
- [ ] T018 [P] [US2] Add `apps/server/src/application/match/passage-guard.test.ts`: a hero that moves into a passage fights the guard under the existing neutral group rules; no route avoids the guard; after the guard is defeated either player's hero passes freely (US2 AC 1 to 3). Covers `Passage.guard`.

### Implementation for User Story 2

- [ ] T019 [US2] Create `apps/server/src/modules/world/generation/guards.ts`: draw one guard strength per map from the configured passage range with `random-choice.ts`, and assign it to every connection. Covers `Connection.guardStrength`. Depends on T012.
- [ ] T020 [US2] Update `apps/server/src/modules/world/generation/armies.ts` and `passages.ts` so each passage tile holds a neutral group `Army` with the connection's guard strength. Covers `Passage.guard`. Depends on T019.
- [ ] T021 [US2] Update `apps/server/src/application/match/enter-tile.ts` and `fight.ts` so that a hero entering a guarded passage triggers the existing neutral group fight, with no change to combat rules, and the guard keeps its losses when the hero retreats. Depends on T020.
- [ ] T022 [US2] Update `apps/server/src/application/match/consequences.ts` so a defeated passage guard gives the same reward as any neutral group and the passage moves from `guarded` to `open`; it never returns to `guarded`. Covers the Passage state transitions in data-model.md. Depends on T021.

**Checkpoint**: User Stories 1 and 2 work: zones with guarded passages.

---

## Phase 5: User Story 3 - Get a fair and worthwhile start (Priority: P3)

**Goal**: Both start zones have equal contents, equal guards, and similar sizes; neutral zones hold richer rewards. Every finished map is checked, and failing seeds are retried.

**Independent Test**: Generate many maps and compare the two start zones and the neutral zones.

### Tests for User Story 3

- [ ] T023 [P] [US3] Add `apps/server/src/modules/world/generation/map-objects.test.ts`: start zones each hold 1 Gold pile, 1 Wood pile, 1 camp, and 1 neutral group; neutral zones hold 2 Gold piles, 1 Wood pile, 1 camp, 2 neutral groups, and 2 items; no object is placed on a barrier or passage (`Zone.contents`).
- [ ] T024 [P] [US3] Add `apps/server/src/modules/world/generation/fairness-check.test.ts`: each rule FR-003 to FR-008 is tested with a map that breaks only that rule (disconnected zone, diagonal gap, passage touching a third zone, unequal object counts, unequal reward totals, unequal guards, size difference above 10%, start-zone object behind a guard). Covers the Zone and Connection invariants.
- [ ] T025 [P] [US3] Extend `apps/server/src/modules/world/generation/reachability.test.ts`: every start-zone object is reachable from its town without a passage tile; every object is reachable once guards are beaten (FR-007).
- [ ] T026 [P] [US3] Extend `apps/server/src/modules/world/generation/generate-world.test.ts`: a seed that fails the final check is replaced by the next seed; when all configured seeds fail, generation returns an explicit error naming the limit and no map (edge case).
- [ ] T027 [P] [US3] Extend `apps/server/src/modules/world/generation/zone-batch.test.ts`: over a fixed seeded batch, every map passes FR-003 to FR-008 (SC-002), and the share of seeds that succeed within the limit is reported (SC-003).

### Implementation for User Story 3

- [ ] T028 [US3] Update `apps/server/src/modules/world/generation/map-objects.ts` to place objects per zone from `Zone.contents`, never on barriers or passages, with equal contents in both start zones. Depends on T016.
- [ ] T029 [US3] Create `apps/server/src/modules/world/generation/obstacles.ts`: place inner obstacles inside zones without cutting a zone into parts, so barriers plus inner obstacles stay within 25 to 35% of the map. Depends on T016.
- [ ] T030 [US3] Extend `apps/server/src/modules/world/generation/reachability.ts` to check reachability from each town to its start-zone objects without passing a passage, and to all objects with passages treated as open. Depends on T028.
- [ ] T031 [US3] Create `apps/server/src/modules/world/generation/fairness-check.ts`: the single final check of FR-003 to FR-008 that returns a named failure reason; it reuses `reachability.ts` and the Zone and Connection invariants. Covers `Zone.contents`, `Connection.guardStrength`, and `Passage.coord`. Depends on T030 and T029.
- [ ] T032 [US3] Update `apps/server/src/modules/world/generation/generate-world.ts` to try seeds up to the configured limit (100), accept only maps that pass `fairness-check.ts`, and throw an explicit error when the limit is reached. Depends on T031.

**Checkpoint**: All generation rules hold and every map is checked before use.

---

## Phase 6: User Story 4 - Choose a route by terrain (Priority: P4)

**Goal**: Each step costs the movement cost of the tile entered. Players see the cheapest known route and its total cost before they confirm it. The server calculates both.

**Independent Test**: Move a hero across two biomes with different costs and compare the preview with the points spent.

### Tests for User Story 4

- [ ] T033 [P] [US4] Extend `apps/server/src/modules/world/movement.test.ts`: a step into a cost-2 tile spends 2 points, diagonal included (US4 AC 1); a hero with 1 point cannot enter a cost-2 tile and keeps the point (US4 AC 2); all-cost-1 maps behave as before (regression); an attack costs the movement cost of the target tile. Covers `Tile.movementCost`.
- [ ] T034 [P] [US4] Add `apps/server/src/modules/world/route-search.test.ts`: with two routes, the cheapest is returned and `RouteQuote.totalCost` equals the sum of entered-tile costs; a tile the player has not discovered is never used; a route blocked by an undiscovered tile is not offered; equal-cost ties are resolved deterministically.
- [ ] T035 [P] [US4] Extend `apps/server/src/application/match/movement.test.ts`: accepting or rejecting `hero.move` gives the same result whatever the undiscovered tiles cost (FR-017).
- [ ] T036 [P] [US4] Add `apps/server/src/application/match/preview-route.test.ts`: the response holds only discovered tiles; it contains no seed, zone, or guard data; a target that is not discovered is rejected with the existing `GameError` shape (contract rules). Covers `RouteQuote.path`.
- [ ] T037 [P] [US4] Add an integration test under `apps/server/src/transport/colyseus/`: `route.preview` reaches only the requesting player, and its payload matches the contract in `contracts/route-preview.md`.
- [ ] T038 [P] [US4] Extend `apps/client/src/features/map/pathfinding.test.ts`: the client displays the server's route and computes no costs of its own (FR-016).
- [ ] T039 [P] [US4] Extend `apps/client/src/features/map/map-interaction.test.ts`: selecting a discovered target sends `hero.previewRoute`, shows the returned cost, and sends `hero.move` only after confirmation.

### Implementation for User Story 4

- [ ] T040 [US4] Update `apps/server/src/modules/world/movement.ts`: a step costs the movement cost of the tile entered, the same for orthogonal and diagonal steps; a step is refused when points are fewer than its cost; a route stops at the first step that cannot be paid. Covers `Tile.movementCost`. Depends on T004.
- [ ] T041 [US4] Update `apps/server/src/application/match/attack.ts` and `enter-tile.ts` so an attack on a hero, guard, or town costs the movement cost of the target tile. Depends on T040.
- [ ] T042 [US4] Create `apps/server/src/modules/world/route-search.ts`: Dijkstra search with a binary heap over tiles the requesting player has discovered, returning the cheapest route as `RouteQuote.path` and `RouteQuote.totalCost`. Undiscovered tiles never affect the result. Depends on T040.
- [ ] T043 [US4] Export the route search and its types from `apps/server/src/modules/world/index.ts`. Depends on T042.
- [ ] T044 [P] [US4] Add the `hero.previewRoute` command (`heroId`, `target`) to `packages/shared/src/protocol/client-to-server/commands.ts`, per `contracts/route-preview.md`.
- [ ] T045 [P] [US4] Add the `route.preview` message (`requestId`, `heroId`, `target`, `path`, `totalCost`; requester only) to `packages/shared/src/protocol/server-to-client/messages.ts`.
- [ ] T046 [P] [US4] Add `movementCost?` to `TileView` in `packages/shared/src/protocol/common/player-view.ts`, present only for discovered passable tiles. Covers `Tile.movementCost`.
- [ ] T047 [US4] Create `apps/server/src/application/match/preview-route.ts`: the use case that combines the world route search with the requesting player's view and rejects undiscovered targets. Depends on T042, T044, T045.
- [ ] T048 [US4] Wire `hero.previewRoute` through `apps/server/src/application/match/execute-command.ts` and export the use case from `apps/server/src/application/match/index.ts`. Depends on T047.
- [ ] T049 [US4] Map `hero.previewRoute` and `route.preview` in the Colyseus transport adapter under `apps/server/src/transport/colyseus/`, sending the response only to the requester. Depends on T048.
- [ ] T050 [US4] Add the preview request and response to the client network adapter under `apps/client/src/network/`. Depends on T045.
- [ ] T051 [US4] Update `apps/client/src/features/map/pathfinding.ts` to display the server's route and remove any local cost assumption. Depends on T050.
- [ ] T052 [US4] Update `apps/client/src/features/map/map-interaction.ts` to request a preview for a discovered target, show the route and its cost, and send `hero.move` only on confirmation. Depends on T051.

**Checkpoint**: Terrain costs apply to moves, attacks, and route previews, and the preview matches the points spent (SC-007).

---

## Phase 7: User Story 5 - Tell biomes apart and change the layout (Priority: P5)

**Goal**: Each biome looks different on discovered tiles. Changed configuration values apply to new maps after a restart; impossible values stop the start.

**Independent Test**: Look at a map on a phone; change a zone's size and a guard's strength and generate again.

### Tests for User Story 5

- [ ] T053 [P] [US5] Extend `apps/client/src/features/map/map-drawing.test.ts`: discovered tiles of different biomes produce different look keys (`Biome.look`).
- [ ] T054 [P] [US5] Extend `apps/server/src/application/match/create-match.test.ts`: a new match uses the configured map size and layout values, and a changed value is used after a restart (US5 AC 2).

### Implementation for User Story 5

- [ ] T055 [US5] Update `apps/client/src/features/map/map-drawing.ts` and `map-assets.ts` to draw each biome with its own look, keyed by `Biome.id` (`Biome.look` is derived from the id). Depends on T046.
- [ ] T056 [US5] Update `apps/server/src/application/match/create-match.ts` to pass the map size and layout values from the validated configuration into generation. Depends on T032.
- [ ] T057 [US5] Make the server refuse to start on an invalid layout or configuration: the validation from T003 runs in the startup path that loads `apps/server/src/config/balance.ts`, and the error names the problem. Add a test for the refusal (US5 AC 3). Depends on T003.

**Checkpoint**: All five user stories work independently.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T058 [P] Update `docs/05_implementation_plan.md` and `docs/06_codebase_tooling_and_ai_instructions.md` for the new rules, config fields, and the route preview protocol (AGENTS.md, Changes).
- [ ] T059 Run `npm run check` (cross-cutting change) and `npm run build` (configuration change); report the actual results.
- [ ] T060 Run the automated steps of `specs/002-map-generation/quickstart.md`; record the measured SC-003 seed success rate. If it is below 999 of 1,000, tune carving targets, not the checks (plan.md Risks).
- [ ] T061 [P] Manual phone test for SC-007: a hero's spent points match the previewed cost over discovered tiles.
- [ ] T062 [P] Manual playtest with the owner for SC-005 (a first passage broken between turns 2 and 6) and for the guard and biome-cost proposals in spec Assumptions.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 is an owner gate; no coding starts before it.
- **Foundational (Phase 2)**: Depends on Setup; blocks all user stories.
- **User Stories (Phases 3 to 7)**: All depend on Phase 2. US1 is the MVP. US2 depends on US1's layout and passages. US3 depends on US1 and US2 (the final check uses guards). US4 depends only on Phase 2 (`Tile.movementCost`) and can start after US1 is in place. US5 depends on US1 (biomes) and US3 (seed retries).
- **Polish (Phase 8)**: Depends on all user stories.

### Story Dependencies

- **US1 (P1)**: Starts after Phase 2. No dependency on other stories.
- **US2 (P2)**: Needs US1's layout and passage tiles.
- **US3 (P3)**: Needs US1 and US2 (guard strengths in the final check).
- **US4 (P4)**: Needs Phase 2; its generation-independent parts (movement, route search, protocol) can run in parallel with US2 and US3.
- **US5 (P5)**: Needs US1 (biomes) and US3 (seed retries and error).

### Within Each User Story

- Tests are written first and must fail before the implementation they cover.
- Layout before carving, carving before barriers, barriers before passages, passages before guards, guards before fairness checks.
- Shared contract (`packages/shared`) before server use case, server before transport, transport before client.

### Parallel Opportunities

- Phase 2: T004 and T006 can run alongside T002 and T003 (different files).
- US1: T007 to T011 (tests) can all run in parallel.
- US3: T023 to T027 (tests) and T028 to T029 (different files) can run in parallel.
- US4: T033 to T039 (tests) and T044 to T046 (shared contract) can run in parallel.
- Different stories can be taken by different people once Phase 2 is done, except where the dependencies above apply.

---

## Parallel Example: User Story 1

```text
# Tests together:
T007 layout.test.ts
T008 barriers.test.ts
T009 passages.test.ts
T010 generate-world.test.ts (determinism)
T011 zone-batch.test.ts (SC-001)
```

## Parallel Example: User Story 4

```text
# Shared contract together:
T044 packages/shared commands.ts (hero.previewRoute)
T045 packages/shared messages.ts (route.preview)
T046 packages/shared player-view.ts (TileView.movementCost)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (owner gate) and Phase 2.
2. Complete Phase 3 (US1): zones, barriers, passages, and their tests.
3. **STOP and VALIDATE**: run the US1 tests and the SC-001 batch.

### Incremental Delivery

1. Setup and Foundational: balance validated, tile model extended.
2. US1: zoned maps (MVP).
3. US2: guarded passages.
4. US3: fair starts and the final check (SC-002, SC-003).
5. US4: terrain costs and route preview (protocol change, owner-agreed).
6. US5: biome looks and configuration refusal.
7. Polish: docs, checks, measurements, manual tests.

---

## Notes

- Task counts: 62 in total. Setup 1, Foundational 5, US1 10, US2 6, US3 10, US4 20, US5 5, Polish 5.
- Per story: US1 10 tasks, US2 6 tasks, US3 10 tasks, US4 20 tasks, US5 5 tasks.
- The paths in `apps/server/src/transport/colyseus/` and `apps/client/src/network/` follow plan.md; the exact file names are chosen during implementation.
- No task changes Fog of War, the seed visibility rule, or the reconnection behavior (AGENTS.md "Do Not Do Without Agreement").
- Commit after each task or logical group.
