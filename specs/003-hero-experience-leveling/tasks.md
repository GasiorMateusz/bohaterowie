# Tasks: Hero Experience and Levels

**Input**: Design documents from `specs/003-hero-experience-leveling/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md)

**Tests**: Required by constitution principle IV. Write each story's tests first and see them fail.

**Paths**: `server/` means `apps/server/src/`, `client/` means `apps/client/src/`, `shared/` means `packages/shared/src/protocol/`.

## Phase 1: Setup

- [x] T001 Record the owner's decisions from `specs/003-hero-experience-leveling/spec.md` in a new section 1.5 of `docs/08_execution_plan.md` (experience, levels, statistics, visibility, retreat survival and movement, the values of `data-model.md` "Balance: `heroes` block"), noting that it replaces the retreat defeat in section 1.3; update the retreat sentence in `docs/05_implementation_plan.md`

## Phase 2: Foundational (blocks all stories)

- [x] T002 [P] Add the `heroes` block to `BalanceConfig` and `defaultBalance` in `server/config/balance.ts`, citing `data-model.md` `heroes.levelStep`, `heroes.maxLevel`, `heroes.pointsPerLevel`, `heroes.winPercent`, `heroes.drawPercent`, `heroes.retreatPercent`, `heroes.formulaBonusPercent`, `heroes.retreatMovement`, `heroes.guardHealthPerStrength`; validate it in `server/config/validate-balance.ts` with cases in `server/config/validate-balance.test.ts`
- [x] T003 [P] Add to `Hero` in `shared/common/entities.ts` the fields `data-model.md` `Hero.experience`, `Hero.level`, `Hero.statPoints`, `Hero.damageBonus`, `Hero.defenseBonus`; set their start values in `createHero` in `server/modules/heroes/hero.ts`; fix every `Hero` literal the typecheck reports (including `client/dev/fixtures.ts`, `client/dev/fixture-view.ts`, `server/tests/support/match-fixture.ts`); assert in `server/modules/heroes/heroes.test.ts` that `defeatHero` resets all five

**Checkpoint**: `npm run check` passes with no behavior change.

## Phase 3: User Story 1 - Experience from a won battle (P1) 🎯 MVP

**Goal**: A winner earns 120% of the hit points lost, each side of a draw 100%, in tactical and formula fights.

**Independent test**: Win a fight with a known number of lost hit points and see `floor(lost × 1.2)` in the hero panel and the result.

- [x] T004 [US1] Write tests in `server/modules/heroes/experience.test.ts` for `awardExperience`: win 50 → 60, draw 50 → 50, 0 lost → 0, fractions round down, adds to the existing total
- [x] T005 [US1] Implement `awardExperience(hero, hitPointsLost, percent)` in `server/modules/heroes/experience.ts` (research.md sections 1, 2) and export it from `server/modules/heroes/index.ts`
- [x] T006 [US1] Add `ownExperience?` and `enemyExperience?` to `CombatResolvedMessage` and `BattleEndedMessage` in `shared/server-to-client/messages.ts` per `contracts/protocol.md`
- [x] T007 [US1] Write formula-fight tests in `server/application/match/experience.test.ts`: neutral and camp win including `heroes.guardHealthPerStrength` × starting strength, no guard bonus when the guard survives, draw, defending hero wins, garrison fight awards only the attacker, two-stage attack awards twice, `enemyExperience` absent when the enemy tile is not visible
- [x] T008 [US1] Award experience for formula fights (research.md sections 3, 4): compute lost unit health and each side's award in `server/application/match/fight.ts`, apply it to the surviving heroes in `server/application/match/attack.ts` (`attackHero`, `attackGuard`, `attackGarrison`, `settleAttacker`), and add the message fields
- [x] T009 [US1] Write tactical tests in `server/application/battle/battle-flow.test.ts`: the winner counts partial damage and both sides' losses, overkill excluded; round-limit draw gives 100% to both; a garrison gets no award; both players receive both values
- [x] T010 [US1] In `server/application/battle/settle-battle.ts`, compute lost hit points as `count × unit health` before the battle minus remaining stack health, award the winner or both in a draw, and fill `ownExperience`/`enemyExperience` in `battle.ended`
- [x] T011 [P] [US1] Show the experience gained in `client/features/battle/combat-view-model.ts`, `client/features/battle/combat-modal.ts` and `client/features/battle/battle-result-modal.ts`, with cases in `combat-view-model.test.ts` and `battle-result-modal.test.ts` (absent values show nothing)
- [x] T012 [P] [US1] Show the hero's experience in `client/features/heroes/selection-view-model.ts` and in the hero slot of `client/features/hud/hud-view-model.ts` and `client/features/hud/hud.ts` (SC-006: visible without opening the panel), with cases in their tests

**Checkpoint**: US1 works on its own.

## Phase 4: User Story 2 - Retreat: reduced experience, survival, movement (P2)

**Goal**: A retreating hero keeps its surviving units, moves back up to 4 movement points and earns 80%; other losers earn nothing.

**Independent test**: Lose one battle by annihilation (0 experience) and retreat from another (80%, hero stays on the board).

**Depends on**: US1.

- [x] T013 [US2] Write tests in `server/application/match/retreat.test.ts` (research.md section 6): attacker walks its trail back by entry cost up to `heroes.retreatMovement`; defender or empty trail takes one random direction, up to 4 steps, same result for the same RNG state; stops before map edge, impassable tile, hero or map object; no legal step stays; remaining movement unchanged; trail cleared at turn change and on hero defeat
- [x] T014 [US2] Add `trails: Record<HeroId, Coord[]>` to `GameState` in `server/application/match/game-state.ts`, initialise it in `create-match.ts` and test fixtures, record the left tile in `enter-tile.ts`, clear it in `change-turn.ts` and `lose-hero.ts`
- [x] T015 [US2] Implement `retreatHero(state, heroId, side, rules)` in `server/application/match/retreat.ts`, using and writing back `state.rngState`, exploring from each tile passed; export it from `server/application/match/consequences.ts`
- [x] T016 [US2] Write tests in `server/application/battle/battle-flow.test.ts`: retreat keeps survivors and gives the loser `floor(lost × 0.8)`; retreat with 0 lost gives 0; annihilated loser gets 0; winning attacker takes the tile only if free; a queued attack on a hero that moved away is dropped as `notAdjacent`; update the old expectations that a retreating hero is defeated
- [x] T017 [US2] In `server/application/battle/settle-battle.ts`, keep the retreating side's survivors, award `heroes.retreatPercent`, move the retreating hero before `conquer`, and skip entering an occupied tile
- [x] T018 [US2] Check `server/application/match/conservation.test.ts`, `server/tests/integration/battle.test.ts` and `server/tests/integration/support/play-battles.ts` against the new retreat result and update what assumes a removed hero
- [x] T019 [P] [US2] Update the retreat confirmation hint in `client/features/battle/battle-hud.ts` to say the hero keeps its units and moves back, with a case in `client/features/battle/battle-hud.test.ts`

**Checkpoint**: US1 and US2 work.

## Phase 5: User Story 3 - Levels up to 200 (P3)

**Goal**: Experience raises the level by `50 × n × (n − 1) / 2`, gives points and stops at 200.

**Independent test**: Cross one threshold, then several at once, then exceed level 200.

**Depends on**: US1.

- [x] T020 [US3] Write tests in `server/modules/heroes/experience.test.ts`: 49 → level 1, 50 → 2, 2,250 → 10, several thresholds in one gain, cap at `data-model.md` `Hero.level` 200 while `Hero.experience` keeps growing, `Hero.statPoints` +2 per level gained
- [x] T021 [US3] Add level calculation and points to `awardExperience` in `server/modules/heroes/experience.ts`, taking `heroes.levelStep`, `heroes.maxLevel`, `heroes.pointsPerLevel` from the caller
- [x] T022 [P] [US3] Show level and unassigned points in `client/features/heroes/selection-view-model.ts` and the level in `client/features/hud/hud-view-model.ts`, with cases in their tests

**Checkpoint**: US1 to US3 work.

## Phase 6: User Story 4 - Statistics affect the army (P4)

**Goal**: The player assigns points to damage or defense; they count in tactical and formula fights.

**Independent test**: Two identical armies with different statistics give different results; 10 points give +20% in a formula fight.

**Depends on**: US3.

- [x] T023 [US4] Write assignment tests in `server/modules/heroes/experience.test.ts` and `server/application/match/assign-points.test.ts`: amounts above `data-model.md` `Hero.statPoints`, zero sum, unknown or enemy hero (same answer), inactive hero and hero in a running or queued battle are refused with no change; allowed after `turn.ready`
- [x] T024 [US4] Add `hero.assignPoints` to `shared/client-to-server/commands.ts` and parse it in `server/application/game/parse-envelope.ts` (non-negative integers), with cases in `parse-envelope.test.ts`
- [x] T025 [US4] Implement `assignPoints` for `data-model.md` `Hero.damageBonus`, `Hero.defenseBonus` in `server/modules/heroes/experience.ts`, the command in `server/application/match/assign-points.ts` using `ownHero` and `lockedHeroIds`, route it in `server/application/match/execute-command.ts`, and update the comment on `checkTurnIsOpen` in `ownership.ts`
- [x] T026 [P] [US4] Add an optional strength scale per side to `resolveCombat` in `server/modules/combat/resolve-combat.ts` (research.md section 2), with cases in `resolve-combat.test.ts`
- [x] T027 [US4] Pass `100 + heroes.formulaBonusPercent × assigned points` from `server/application/match/fight.ts` and `attack.ts` (100 without a hero), with cases in `server/application/match/experience.test.ts`
- [x] T028 [P] [US4] Add `data-model.md` `BattleStack.damageBonus`, `BattleStack.defenseBonus` in `server/modules/battle/stack.ts` and apply them in `server/modules/battle/damage.ts`, with cases in `damage.test.ts` (defense bonus stacks with Defend, minimum 1 damage per unit)
- [x] T029 [US4] Add `damage`, `defense` to `BattleStackView` and `heroLevels` to `BattleView` in `shared/common/battle.ts`, and `data-model.md` `Battle.heroLevels` in `server/modules/battle/battle.ts`; set bonuses and levels in `server/application/battle/start-battle.ts`; project them in `server/application/battle/project-battle.ts`; fix client fixtures the typecheck reports
- [x] T030 [US4] Add visibility tests in `server/application/battle/project-battle.test.ts` and `server/application/match/hidden-information.test.ts`: both participants see levels and boosted values, a garrison has no level, and `EnemyHeroView` carries none of the five `Hero` fields outside a battle
- [x] T031 [P] [US4] Add assign-damage and assign-defense actions to `client/features/heroes/selection-view-model.ts` and `selection-panel.ts`, show the current bonuses, send the command from `client/app/overlay.ts`, with cases in `selection-view-model.test.ts`
- [x] T032 [P] [US4] Use the stack's `damage` and `defense` in `client/features/battle/battle-details.ts` and show both hero levels in `client/features/battle/battle-view-model.ts` and `battle-hud.ts`, with cases in their tests

**Checkpoint**: All stories work.

## Phase 7: Polish

- [ ] T033 Add one integration case in `server/tests/integration/battle.test.ts`: retreat, experience in `battle.ended`, then `hero.assignPoints` over the network
- [ ] T034 Run `npm run check` and `npm run build`, then the manual steps in `specs/003-hero-experience-leveling/quickstart.md`; record the results in `docs/10_implementation_progress.md`

## Dependencies & Execution Order

Phase 1 → Phase 2 → US1 → then US2 and US3 (either order) → US4 (needs US3) → Polish.

US2 and US3 touch different rules but share `settle-battle.ts`, the HUD view model and test files, so run them one after the other unless each has its own branch.

## Parallel Examples

- Foundational: T002, T003
- US1: T011, T012 after T008 and T010
- US2: T019 alongside T013–T018
- US3: T022 after T021
- US4: T026 with T028; T031 with T032

## Implementation Strategy

1. **MVP**: Phases 1–3 (experience earned and visible). Stop and validate.
2. Add retreat (US2), then levels (US3), then statistics (US4), with `npm run check` at each checkpoint.
3. Commit after each story.
