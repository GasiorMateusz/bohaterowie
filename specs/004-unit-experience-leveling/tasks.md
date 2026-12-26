# Tasks: Unit Experience and Levels

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md)

**Tests**: included, because the constitution requires them. Write each test first and see it fail.

Paths under `server/`, `client/` and `shared/` mean `apps/server/src/`, `apps/client/src/` and `packages/shared/src/`.

## Phase 1: Setup

- [x] T001 Run `npm install` if needed, then `npm run check` at the repository root and record any failure that exists before this feature

## Phase 2: Foundational

**Purpose**: shared types, balance values and the opponent filter. All stories depend on these.

- [x] T002 [P] Add `experience?`, `level?` and `experienceToNext?` to `UnitStack` in shared/protocol/common/entities.ts (data-model.md `UnitStack.experience`, `UnitStack.level`, `UnitStack.experienceToNext`)
- [x] T003 [P] Add tests in server/config/validate-balance.test.ts for accepted and rejected `unitExperience` values (data-model.md `Balance.levels`, `Balance.formulaStrengthPercent`)
- [x] T004 Add the `unitExperience` block to server/config/balance.ts and its validation to server/config/validate-balance.ts (data-model.md `Balance.levels`, `Balance.formulaStrengthPercent`)
- [x] T005 [P] Add section 1.8 "Unit experience and levels" to docs/08_execution_plan.md with the values and rules from spec.md
- [x] T006 [P] Add a test in server/application/match/hidden-information.test.ts: enemy hero armies, enemy garrisons and `enemyLosses` carry only `unitTypeId` and `count`
- [x] T007 Make `orderStacks` in server/application/match/unit-order.ts return only `unitTypeId` and `count`

**Checkpoint**: nothing creates experience yet, and it cannot reach the opponent.

## Phase 3: User Story 1 - Surviving units share the experience of a fight (P1) MVP

**Goal**: surviving stacks earn experience and keep it through merges and transfers.

**Independent Test**: win a fight with known lost hit points and survivors, then check each stack's experience.

- [x] T008 [P] [US1] Write tests in server/modules/heroes/unit-experience.test.ts for the fight share and transfer share: 120 experience over 8 militia and 4 archers gives 80 and 40; rounding down; zero amount stores no field; no survivors; losses keep the per-unit value
- [x] T009 [P] [US1] Add tests in server/modules/heroes/heroes.test.ts for merge (totals add up) and exchange (totals conserved, both directions in one command, swaps computed from the armies before the exchange)
- [x] T010 [US1] Create server/modules/heroes/unit-experience.ts with the fight share and the moved share (data-model.md "State changes", `UnitStack.experience`) and export them from server/modules/heroes/index.ts
- [x] T011 [US1] Keep experience in `addUnits` in server/modules/heroes/army.ts and in `applyGifts` in server/modules/heroes/exchange.ts
- [x] T012 [P] [US1] Add tests in server/application/match/experience.test.ts: formula fight win, draw, loss with survivors, hero and garrison sides, neutral and camp guards get none, camp reward and recruits merge without new experience
- [x] T013 [P] [US1] Add tests in server/application/battle/battle-flow.test.ts: tactical win, loss without retreat, retreat, round-limit draw, garrison defender, and a follow-up garrison fight that already has the new experience
- [x] T014 [US1] Apply the fight share in server/application/match/fight.ts for every side with a player, using `experienceFor(hitPointsLost, percent)`
- [x] T015 [US1] Apply the fight share in server/application/battle/settle-battle.ts for both sides, including a garrison defender
- [x] T016 [US1] Run the server tests and add the expected experience to existing assertions that compare whole armies after a fight

**Checkpoint**: experience is earned and kept. It has no effect yet.

## Phase 4: User Story 2 - Units gain up to 3 levels that boost their stats (P2)

**Goal**: the average per unit gives level 0 to 3, with boosts in both kinds of fight.

**Independent Test**: compare the battle values of a stack at each threshold with a fresh stack of the same type.

**Depends on**: US1

- [x] T017 [US2] Add level tests to server/modules/heroes/unit-experience.test.ts: just below and at 15, 45 and 105 per unit, two thresholds in one gain, cap at 3, averaging after recruits lowers the level
- [x] T018 [US2] Add the level and experience-to-next functions to server/modules/heroes/unit-experience.ts and export them from server/modules/heroes/index.ts (data-model.md `UnitStack.level`, `UnitStack.experienceToNext`)
- [x] T019 [P] [US2] Add tests in server/modules/combat/resolve-combat.test.ts for a per-stack percentage combined with the side scale: a level 2 stack of strength 10 counts as 12
- [x] T020 [US2] Accept an optional per-stack percentage in `resolveCombat` in server/modules/combat/resolve-combat.ts, leaving `armyStrength` unchanged
- [x] T021 [US2] Pass `100 + formulaStrengthPercent * level` to `resolveCombat` from server/application/match/fight.ts, with a test in server/application/match/experience.test.ts
- [x] T022 [P] [US2] Add tests in server/modules/battle/actions.test.ts and server/application/battle/project-battle.test.ts: `speedBonus` extends reachable hexes and routes; a level 3 stack has +1 defense, +2 damage and +1 speed on top of hero points
- [x] T023 [US2] Add `level` and `speedBonus` to `BattleStack` and `createStack` in server/modules/battle/stack.ts (data-model.md `BattleStack.level`, `BattleStack.speedBonus`), and add `speedBonus` to the speed used in server/modules/battle/actions.ts and server/modules/battle/advance-battle.ts
- [x] T024 [US2] Add the level boosts to hero bonuses in `placeSide` in server/application/battle/start-battle.ts
- [x] T025 [US2] Add `level` and `speed` to `BattleStackView` in shared/protocol/common/battle.ts
- [x] T026 [US2] Fill `level` and `speed`, and use the boosted speed in `legalOptions`, in server/application/battle/project-battle.ts
- [x] T027 [US2] Add `level` and `speed` to the battle stacks in client/dev/fixture-view.ts and to stack fixtures in client tests that fail type checking

**Checkpoint**: levels change the outcome of fights.

## Phase 5: User Story 3 - Player sees unit levels (P3)

**Goal**: the owner sees levels, progress and the experience earned; the opponent sees levels only in a shared battle.

**Independent Test**: level up a stack and check the army view, the fight report and the opponent's projection.

**Depends on**: US1 and US2

- [x] T028 [US3] Add tests in server/application/match/project-player.test.ts: own heroes and garrison carry `level` and `experienceToNext`; the opponent's projection carries neither
- [x] T029 [US3] Add `level` and `experienceToNext` to own hero armies and garrison in server/application/match/project-player.ts (data-model.md `UnitStack.level`, `UnitStack.experienceToNext`)
- [x] T030 [US3] Add `ownUnitExperience?` to `battle.ended` and `combat.resolved` in shared/protocol/server-to-client/messages.ts
- [x] T031 [US3] Send `ownUnitExperience` (sum of the shares given) from server/application/match/fight.ts and server/application/battle/settle-battle.ts, with tests in server/application/match/experience.test.ts and server/application/battle/battle-flow.test.ts
- [x] T032 [P] [US3] Show level and experience needed per unit in army text in client/ui/labels.ts and client/features/heroes/selection-view-model.ts, with tests in client/features/heroes/selection-view-model.test.ts
- [x] T033 [P] [US3] Show level and experience needed on garrison rows in client/features/settlement/town-view-model.ts and client/features/settlement/town-screen.ts, with tests in client/features/settlement/town-view-model.test.ts
- [x] T034 [P] [US3] Show Level and Speed in client/features/battle/battle-details.ts, with tests in client/features/battle/battle-details.test.ts
- [x] T035 [P] [US3] Show the unit experience earned in client/features/battle/combat-view-model.ts, client/features/battle/combat-modal.ts and client/features/battle/battle-result-modal.ts, with tests in the matching test files

## Phase 6: Polish

- [x] T036 Run `npm run check` and `npm run build` and fix failures
- [ ] T037 Walk through "In the game" in specs/004-unit-experience-leveling/quickstart.md with two players
- [x] T038 Add the result to docs/10_implementation_progress.md

## Dependencies

Setup → Foundational → US1 → US2 → US3 → Polish. The stories build on each other, so they do not run side by side.

## Parallel Opportunities

- Foundational: T002, T003, T005, T006
- US1: tests T008, T009, T012, T013
- US2: tests T019 and T022
- US3: client tasks T032 to T035, after T029 to T031

## Implementation Strategy

The MVP is Phases 1 to 3: units collect experience correctly and nothing leaks. It has no visible effect, so the first release worth playing needs Phase 4 too. Commit after each phase.
