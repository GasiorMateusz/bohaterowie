# Tasks: Game Settings in the Lobby

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md)

**Tests**: included, because the constitution (IV) requires a test for every new or fixed behavior. Write each test first and see it fail.

**Paths**: relative to the repository root. `server/` means `apps/server/src/`, `client/` means `apps/client/src/`, `shared/` means `packages/shared/src/protocol/`.

## Phase 1: Setup

- [x] T001 Run `npm ci` in the worktree root (package.json), so that `@heroes/shared` does not resolve to the main checkout, then confirm `npm run check` passes before any change

## Phase 2: Foundational

**Purpose**: what every story needs. Matches still play exactly as before when this phase is done.

- [x] T002 [P] Write failing tests for obstacle clamping (every size 20..32 with share 25 and 35 gives a map) in server/modules/world/generation/generate-world.test.ts
- [x] T003 Clamp the blocked-tile count as in research.md R1 in server/modules/world/generation/attempt.ts
- [x] T004 [P] Add the `MatchSettings` DTO with all fields of data-model.md in shared/common/match-settings.ts and export it from packages/shared/src/index.ts
- [x] T005 Write failing tests in server/config/match-settings.test.ts: defaults come from the balance, default settings leave the balance values unchanged, a configured default outside its limits fails, and the input balance is not mutated
- [x] T006 Create server/config/match-settings.ts with the limits table, `defaultMatchSettings(balance)`, a startup check of the defaults and `applyMatchSettings(balance, settings)` returning the balance unchanged (stories add the fields); call the check from server/index.ts
- [x] T007 Replace `GameSessionOptions.engine` with `createEngine(balance)`, build one engine per match, and set the maximum path length for a 32 × 32 map, in server/application/game/game-session.ts
- [x] T008 Update the engine wiring in server/transport/colyseus/game-server.ts, server/tests/support/fake-engine.ts, server/tests/integration/support/test-server.ts, server/application/game/game-session.test.ts and server/application/game/real-rules.test.ts

**Checkpoint**: `npm run check` passes.

## Phase 3: User Story 1 - Match length and map size (P1) 🎯 MVP

**Goal**: a player changes the turn limit and map size in a Settings tab and the next match uses them.

**Independent Test**: set 25 turns and 28 × 28, both press Ready, check the map size and the turn counter.

### Tests

- [x] T009 [P] [US1] Failing tests for applying `turnLimit` and `mapSize` and rejecting values outside limits in server/config/match-settings.test.ts
- [x] T010 [P] [US1] Failing tests for parsing `lobby.configure` (unknown field type, empty changes, outside limits) in server/application/game/parse-envelope.test.ts
- [x] T011 [P] [US1] Failing tests: configure in lobby changes settings, a match uses them, configure during a match is `INVALID_PHASE`, an unchanged value is `ILLEGAL_ACTION`, in server/application/game/game-session.test.ts
- [x] T012 [P] [US1] Failing view model tests for the settings tab (value, limits, default shown; tab switch keeps readiness) in client/features/lobby/settings-view-model.test.ts

### Implementation

- [x] T013 [US1] Add `lobby.configure` to shared/client-to-server/commands.ts and `settings` to `PublicRoomState` and `WireRoomState` in shared/common/room.ts, per contracts/protocol.md
- [x] T014 [US1] Validate changes and apply `MatchSettings.turnLimit` and `MatchSettings.mapSize` (limits: data-model.md) in server/config/match-settings.ts
- [x] T015 [US1] Parse `lobby.configure`, sending only known fields onward, in server/application/game/parse-envelope.ts
- [x] T016 [US1] Add an in-memory settings store (data-model.md `LobbyState.settings`) in server/application/game/settings-store.ts and export it from server/application/game/index.ts
- [x] T017 [US1] Run `lobby.configure`, publish the settings and build the match engine from them in server/application/game/game-session.ts
- [x] T018 [US1] Create one settings store for all rooms in server/transport/colyseus/game-server.ts, and add the `settings` JSON field in server/transport/colyseus/room-state.ts and server/transport/colyseus/write-room-state.ts
- [x] T019 [US1] Decode `settings` in client/network/wire-decoder.ts and cover it in client/network/wire-decoder.test.ts
- [x] T020 [US1] Confirm a pending `lobby.configure` in client/session/app-state.ts
- [x] T021 [P] [US1] Expose limits and defaults to the client at build time, like `__BALANCE__`, in apps/client/vite.config.ts and client/app/display-balance.ts
- [x] T022 [US1] Build the settings view model (turn limit, map size) in client/features/lobby/settings-view-model.ts
- [x] T023 [US1] Add the Players and Settings tabs in client/features/lobby/lobby-screen.ts, the controls in client/features/lobby/settings-panel.ts and phone-sized styles in client/style.css
- [x] T024 [P] [US1] Add settings to the dev doubles in client/dev/fake-gateway.ts, client/dev/wire-state.ts, client/dev/app-state.ts and client/dev/fixtures.ts
- [x] T025 [US1] Use the match `turnLimit` in the in-game display balance in client/app/overlay.ts

**Checkpoint**: one player can set both values and play that match. Do not release without Phase 4.

## Phase 4: User Story 2 - Both players agree (P2)

**Goal**: nobody starts a match with settings they have not seen.

**Independent Test**: with two devices, change a value while the other player is ready.

### Tests

- [x] T026 [P] [US2] Failing tests for clearing both `lobbyReady` flags in server/modules/session/session.test.ts
- [x] T027 [P] [US2] Failing tests in server/application/game/game-session.test.ts: revision rises on change and reset, Ready with an old revision is `STALE_STATE`, two edits of different fields both survive, settings survive a player leaving and a new room with a new revision of 0
- [x] T028 [P] [US2] Failing tests for clearing local readiness on a new revision in client/session/game-client.test.ts

### Implementation

- [x] T029 [US2] Add `lobby.resetSettings`, `settingsRevision` on `lobby.ready` and in the public and wire state, in shared/client-to-server/commands.ts and shared/common/room.ts
- [x] T030 [US2] Add the function that clears both players' readiness in server/modules/session/session.ts and export it from server/modules/session/index.ts
- [x] T031 [US2] Parse the new command and field in server/application/game/parse-envelope.ts
- [x] T032 [US2] Keep `LobbyState.settingsRevision` (data-model.md), reset readiness, check the revision on Ready and handle reset in server/application/game/game-session.ts
- [x] T033 [US2] Publish `settingsRevision` in server/transport/colyseus/room-state.ts and server/transport/colyseus/write-room-state.ts, and decode it in client/network/wire-decoder.ts
- [x] T034 [US2] Send the seen revision with Ready, clear `lobbyReady` on a new revision and confirm reset in client/session/app-state.ts and client/session/game-client.ts
- [x] T035 [US2] Show "settings changed", mark values that differ from the default and add "Reset to defaults" in client/features/lobby/settings-view-model.ts, client/features/lobby/settings-panel.ts and client/features/lobby/lobby-view-model.ts
- [x] T036 [US2] Update `lobby.ready` senders in server/tests/integration/support/test-client.ts and client/dev/fake-gateway.ts, and add a two-client integration test in server/tests/integration/settings.test.ts

**Checkpoint**: US1 and US2 together are releasable.

## Phase 5: User Story 3 - What is on the map (P3)

**Goal**: players choose artifacts, object levels, guard strength and obstacle share.

**Independent Test**: set each to its lowest and highest, start matches, check counts, guards and rewards.

### Tests

- [x] T037 [P] [US3] Failing tests for object levels, artifacts and guard scaling with rounding in server/config/match-settings.test.ts
- [x] T038 [P] [US3] Failing tests for counts per zone, equal start zones, all-low with no artifacts giving a map, and unchanged default maps for a fixed seed, in server/modules/world/generation/map-objects.test.ts and server/modules/world/generation/generate-world.test.ts
- [x] T039 [P] [US3] Failing tests: a `MapGenerationError` leaves both players unready in the lobby and tells both, other errors still give `INTERNAL_ERROR`, in server/application/game/game-session.test.ts

### Implementation

- [x] T040 [US3] Add `objectLevels` and `artifacts` to the map rules in server/modules/world/generation/map-rules.ts, server/config/balance.ts and server/config/validate-balance.ts
- [x] T041 [US3] Derive zone contents from the layout, levels and artifacts in server/modules/world/generation/layout.ts and server/modules/world/generation/attempt.ts
- [x] T042 [US3] Redraw neutral zone contents, bounded, until richer than a start zone (research.md R2) in server/modules/world/generation/attempt.ts
- [x] T043 [US3] Apply `MatchSettings.artifacts`, `MatchSettings.obstaclePercent`, `MatchSettings.resourcePiles`, `MatchSettings.guardedObjects` and `MatchSettings.guardStrength` (data-model.md) in server/config/match-settings.ts and parse them in server/application/game/parse-envelope.ts
- [x] T044 [US3] Throw `MapGenerationError` from server/modules/world/generation/generate-world.ts and export it from server/modules/world/index.ts
- [x] T045 [US3] Add `match.startFailed` to shared/server-to-client/messages.ts and handle the failure in server/application/game/game-session.ts
- [x] T046 [US3] Handle `match.startFailed` (clear the pending Ready, show the text of contracts/protocol.md) in client/session/app-state.ts, client/session/game-client.ts, client/network/colyseus-gateway.ts and client/features/lobby/lobby-view-model.ts, with tests in client/session/game-client.test.ts
- [x] T047 [US3] Add the five map controls under a "Map" heading in client/features/lobby/settings-view-model.ts and client/features/lobby/settings-panel.ts

**Checkpoint**: every map setting changes the generated map.

## Phase 6: User Story 4 - Game rules (P4)

**Goal**: players set movement, vision, week length, starting resources and daily income.

**Independent Test**: change each and observe it in a match.

### Tests

- [x] T048 [P] [US4] Failing tests that each rule field reaches the match state and turn change in server/config/match-settings.test.ts and server/application/game/real-rules.test.ts
- [x] T049 [P] [US4] Failing tests that in-game view models show the match values in client/features/hud/hud-view-model.test.ts

### Implementation

- [x] T050 [US4] Apply `MatchSettings.movementPerTurn`, `MatchSettings.visionRadius`, `MatchSettings.turnsPerWeek`, `MatchSettings.startingResources.gold`, `MatchSettings.startingResources.wood`, `MatchSettings.dailyIncome.gold` and `MatchSettings.dailyIncome.wood` (data-model.md) in server/config/match-settings.ts and parse them in server/application/game/parse-envelope.ts
- [x] T051 [US4] Add the controls under a "Game" heading with the turn limit in client/features/lobby/settings-view-model.ts and client/features/lobby/settings-panel.ts
- [x] T052 [US4] Use the match `turnsPerWeek`, `movementPerTurn` and `dailyIncome` in the in-game display balance in client/app/overlay.ts

**Checkpoint**: every setting works.

## Phase 7: Polish

- [x] T053 Add a sweep test for SC-004 (lowest and highest of each setting, 99 of 100 seeds) and SC-005 (all-low, no artifacts, 32 × 32, under 2 seconds) in server/tests/integration/settings-sweep.test.ts, keeping `npm run check` reliable
- [x] T054 [P] Record the settings, protocol and limits in docs/05_implementation_plan.md and docs/08_execution_plan.md
- [x] T055 [P] Mention the Settings tab in README.md
- [x] T056 Run `npm run check`, `npm run build` and the two-device steps of specs/004-lobby-game-settings/quickstart.md

## Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → US4 → Polish
```

- US2 needs the command and state from US1.
- US3 and US4 need US1; either can go first. They share match-settings.ts, parse-envelope.ts and the settings panel, so do not edit them at the same time.
- T002 and T003 are independent of everything else.

## Parallel Examples

- US1: T009, T010, T011, T012 together; later T021 and T024.
- US2: T026, T027, T028 together.
- US3: T037, T038, T039 together.
- US4: T048, T049 together.
- Polish: T054, T055 together.

## Implementation Strategy

The first release is Phases 1 to 4: turn limit and map size, agreed by both players. US1 alone proves the path but could start a match with unseen settings. Then add US3 and US4, running `npm run check` at each checkpoint and committing each phase.
