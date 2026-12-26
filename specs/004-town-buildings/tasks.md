---
description: 'Task list for Town Buildings'
---

# Tasks: Town Buildings

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md)

**Tests**: Included, because the constitution (principle IV) requires them. Write each story's tests before its implementation and see them fail.

Paths starting `server/` and `client/` are under `apps/server/src/` and `apps/client/src/`; `shared/` is `packages/shared/src/protocol/`.

## Phase 1: Setup

- [x] T001 Run `npm run check` in the repository root and note any failure that exists before the change

---

## Phase 2: Foundational (blocks all stories)

**Purpose**: New contract, balance and empty starting town. The project type-checks and tests pass at the end.

- [x] T002 Add `BuildingId` in `shared/common/ids.ts`; add `Town.buildings` and `OwnTown` (`data-model.md`: `Town.buildings`, `Town.weeklyGrowth`, `OwnTown.builtToday`) in `shared/common/entities.ts`; use `OwnTown` for `OwnPlayerView.town` in `shared/common/player-view.ts`; export the new types from `packages/shared/src/index.ts` if it lists types by name
- [x] T003 Add `buildings` to `server/config/balance.ts` with the values from the spec's Balance Values (`data-model.md`: `BuildingsBalance.townhall`, `BuildingsBalance.units`); remove `units.*.weeklyGrowth` and `recruitPoolWeeks.starting`; update `server/config/balance.test.ts`
- [x] T004 Apply `data-model.md` "Validation at start-up" in `server/config/validate-balance.ts`, with cases in `server/config/validate-balance.test.ts` (level counts, unknown unit, unit named `townhall`, cost and effect not rising); drop the `recruitPoolWeeks.starting` check
- [x] T005 Change `createTown` in `server/modules/settlement/town.ts` to take the unit type ids and return `OwnTown` with no buildings, zero growth and pool, and `builtToday: false`; drop `weeklyGrowth` from `RecruitableUnit`; let `recruit` and `growRecruits` keep the `OwnTown` type; update `server/modules/settlement/settlement.test.ts`
- [x] T006 Use `OwnTown` in `server/application/match/game-state.ts`, `state-access.ts`, `ownership.ts` and `create-match.ts`; update `create-match.test.ts` to expect the empty town
- [x] T007 In `server/application/match/project-player.ts` and `unit-order.ts`, remove `builtToday` from the enemy town and send `buildings` and `weeklyGrowth` with keys in balance order (`contracts/protocol.md`, Views); cover in `project-player.test.ts` and extend `hidden-information.test.ts` so that changing an unseen enemy town's buildings leaves the view unchanged and no enemy view has `builtToday`
- [x] T008 In `server/tests/support/match-fixture.ts`, give fixture towns level 1 unit buildings with one week of growth in the pool, so existing tests keep their recruits; add the new fields in `server/tests/support/fake-engine.ts`, `server/application/game/player-view.test.ts` and `client/dev/fixture-view.ts`
- [x] T009 Fix the remaining uses of the removed fields: `client/features/settlement/town-view-model.ts` and its test (show `town.weeklyGrowth`), and tests under `server/application/` that rely on a starting pool from `createMatch` (`conservation.test.ts`, `real-rules.test.ts`); run `npm run check`

**Checkpoint**: Towns start empty; nothing can be built yet.

---

## Phase 3: User Story 1 - Build a unit building to recruit (P1) 🎯 MVP

**Goal**: Buy level 1 of a unit building, get half a week of recruits at once and a full week later.

**Independent Test**: Start a match, see no recruits, build one unit building, recruit from it, play into the next week.

### Tests

- [x] T010 [P] [US1] Add build tests in `server/modules/settlement/settlement.test.ts`: price paid; half rounded up (archers 3); `builtToday` blocks a second purchase; unknown building (including `constructor`) and too little Gold or Wood are rejected and change nothing
- [x] T011 [P] [US1] Add `town.build` cases to `server/application/match/town-and-exchange.test.ts` (enemy or unknown town, Ready, check order from `data-model.md`), a siege case to `combat.test.ts`, daily reset and next-week growth to `turn-change.test.ts`
- [x] T012 [P] [US1] Add `town.build` cases to `server/application/game/parse-envelope.test.ts`
- [x] T013 [P] [US1] Add client tests in `client/features/settlement/town-view-model.test.ts` (price, effect, unavailable reasons) and `client/app/ui-controller.test.ts` (Build asks, Cancel sends nothing, Confirm sends once, closing or switching tab drops the question)

### Implementation

- [x] T014 [US1] Add the `town.build` command to `shared/client-to-server/commands.ts` and parse it in `server/application/game/parse-envelope.ts` (`contracts/protocol.md`, Command)
- [x] T015 [US1] Create `server/modules/settlement/build.ts` for unit buildings and export it from `server/modules/settlement/index.ts` (`data-model.md`: "Rules", build checks 4–7, `Town.buildings`, `Town.weeklyGrowth`, `OwnTown.builtToday`); take the level list from `BuildingsBalance.units`
- [x] T016 [US1] Add the `build` use case to `server/application/match/town-commands.ts` (checks 1–3) and route it in `execute-command.ts`
- [x] T017 [US1] Reset `OwnTown.builtToday` for every town on a new turn in `server/application/match/change-turn.ts` (`data-model.md`: `OwnTown.builtToday`)
- [x] T018 [US1] Include `town.build` in `server/tests/support/random-command.ts` and in the invariants of `server/application/match/conservation.test.ts`
- [x] T019 [US1] In `client/features/settlement/town-view-model.ts`, add to each recruit row the building's level, next price and effect or "highest level", the reason it is unavailable, and the command; add the "already built today" notice
- [x] T020 [US1] Keep the pending building in `UiState.town` in `client/app/ui-controller.ts` with ask, cancel and confirm actions; wire them in `client/app/overlay.ts`
- [x] T021 [US1] In `client/features/settlement/town-screen.ts`, show Build in each unit card and replace it with Cancel (same place) and Confirm while pending (`research.md` 7); adjust `client/style.css` only if needed; keep Garrison as the opening tab

**Checkpoint**: MVP playable.

---

## Phase 4: User Story 2 - Upgrade a unit building (P2)

**Goal**: Level 2 raises weekly growth and nothing else.

**Independent Test**: With a level 1 building, buy level 2 and compare the next week's recruits.

The build rules from US1 already work from the level list, so this story mostly proves them.

- [x] T022 [US2] Add level 2 cases to `server/modules/settlement/settlement.test.ts` (pool unchanged, growth 12, cap 24, third level rejected, level 2 only after level 1) and fix `server/modules/settlement/build.ts` if any fails
- [x] T023 [US2] Add upgrade and highest-level cases to `client/features/settlement/town-view-model.test.ts` (button reads Upgrade; no button at level 2) and complete `town-view-model.ts` and `town-screen.ts` in `client/features/settlement/`

**Checkpoint**: US1 and US2 work.

---

## Phase 5: User Story 3 - Townhall for daily Gold (P3)

**Goal**: Three Townhall levels add 1, 2 and 3 Gold to daily income.

**Independent Test**: Buy the levels on consecutive days and compare the Gold received.

### Tests

- [x] T024 [P] [US3] Add Townhall cases to `server/modules/settlement/settlement.test.ts` (three levels, fourth rejected, shares the daily limit) and to `server/application/match/turn-change.test.ts` (6 Gold at level 1, 8 at level 3, nothing on the day of purchase, only the owner)
- [x] T025 [P] [US3] Add Townhall row cases to `client/features/settlement/town-view-model.test.ts`

### Implementation

- [x] T026 [US3] Handle `townhall` in `server/modules/settlement/build.ts` and export its daily Gold from the module (`data-model.md`: `BuildingsBalance.townhall`, `dailyGold` is the level's total)
- [x] T027 [US3] Add the owner's Townhall Gold to `dailyIncome` in `server/application/match/change-turn.ts`
- [x] T028 [US3] Show the Townhall card above the unit cards on the Recruitment tab in `client/features/settlement/town-view-model.ts` and `town-screen.ts`, with the same confirmation

**Checkpoint**: All stories work.

---

## Phase 6: Polish

- [x] T029 [P] Update `docs/08_execution_plan.md` (D1 and section 1.2: empty starting pool, buildings, prices, income)
- [x] T030 [P] Update `docs/05_implementation_plan.md` (`Town`, `town.build`, town panel) and `README.md` (how to play)
- [x] T031 Run `npm run check` and `npm run build`
- [x] T032 Run the manual steps in `specs/004-town-buildings/quickstart.md`, including the 5-tap count and portrait readability (SC-001, SC-002)
  - Run on the built server with two browser tabs at 375×812, not on phones. The two-week cap (16 militia) was not played out; unit tests cover it.

---

## Dependencies & Execution Order

Phase 1 → 2 → US1 → US2 and US3 → Polish.

- US2 and US3 both need `build.ts` and the client cards from US1. They share files, so run them one after the other.
- Phase 2: T002 → T003 → T004, T005 → T006 → T007, T008 → T009.
- US1: T014 → T015 → T016 → T017, T018; T019 → T020 → T021. Server (T015–T018) and client (T019–T021) can run in parallel after T014.

## Parallel Examples

- **US1**: T010, T011, T012, T013 (different files).
- **US2**: none; two short tasks done in order.
- **US3**: T024 and T025.
- **Polish**: T029 and T030.

## Implementation Strategy

Deliver phases 1–3 first and try it in a real match. Then add US2, then US3. Commit after each phase. Phase 2 alone leaves towns unable to recruit, so do not merge it without US1.
