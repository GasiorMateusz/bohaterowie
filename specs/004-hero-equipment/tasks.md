# Tasks: Hero Equipment and Artifacts

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md),
[quickstart.md](quickstart.md)

**Tests**: included, because the constitution requires a test for every new behavior. Write each
test first and see it fail.

**Paths**: `server/` means `apps/server/src/`, `client/` means `apps/client/src/`, `shared/` means
`packages/shared/src/protocol/`. A contract change updates its client fixtures
(`client/dev/`) and test support in the same task, so that typecheck passes after each phase.

## Phase 1: Setup

- [x] T001 Record the approved rules as new section 1.7 in `docs/08_execution_plan.md`: slots, levels, the catalogue from data-model.md, map counts, camp chance 50%, inventory 6, visibility

## Phase 2: Foundational (blocks all stories)

- [x] T002 Add `ArtifactSlot`, `ArtifactStat` and `ArtifactType` (data-model.md `ArtifactType.name`, `ArtifactType.slot`, `ArtifactType.level`, `ArtifactType.modifiers`) to `shared/common/entities.ts`
- [x] T003 Write failing tests for the rules under "Validation at startup" in data-model.md in `server/config/balance.test.ts`
- [x] T004 Add the approved catalogue as `artifacts`, add `map.artifacts` (research.md section 6) and set data-model.md `Balance.inventoryLimit` in `server/config/balance.ts`; validate data-model.md `Balance.artifacts` and `Balance.map.artifacts` in `server/config/validate-balance.ts`; update limit-of-3 expectations in existing tests
- [x] T005 Write failing generation tests in `server/modules/world/generation/map-objects.test.ts` and `generate-world.test.ts`: identical start-zone artifacts with distinct ids, level 1 in start and level 2 in neutral zones, default 2 and 4, no repeated type in a zone, camp artifact only in neutral zones with level 3, unknown-fit error
- [x] T006 Implement research.md section 6 in `server/modules/world/generation/{map-rules,layout,map-objects,generate-world}.ts`: remove `ZoneContents.items` and the start-zone item check, assign item ids at placement, pass catalogue type ids by level from `server/application/match/create-match.ts`; data-model.md `Item.typeId`
- [x] T007 Add data-model.md `Camp object.artifactId` to the camp object in `shared/common/entities.ts`, set it in `server/modules/world/generation/map-objects.ts` with an empty `reward`, and list it in the item registry
- [x] T008 Write failing tests in `server/application/match/collecting.test.ts` and `combat.test.ts`: a beaten artifact camp gives the artifact; with a full inventory it stays on the camp tile; a draw or defeat keeps the camp
- [x] T009 Implement research.md section 7 in `reward()` of `server/application/match/attack.ts`, replacing the camp with an item object before the hero enters the tile
- [x] T010 Run `npm run check`; adjust only seed-dependent expected values in tests under `server/`

**Checkpoint**: maps hold catalogue artifacts that can be collected.

## Phase 3: User Story 1 - Equip an artifact and get its effect (P1)

**Goal**: worn artifacts change the army and the hero's movement.
**Independent test**: give a hero a known artifact, equip it through the command, and check the
values in the next fight and after the next turn change.

- [x] T011 [US1] Add data-model.md `Hero.equipment` to `shared/common/entities.ts`, initialise it in `createHero` in `server/modules/heroes/hero.ts`, and update fixtures in `client/dev/` and `server/tests/support/`
- [x] T012 [US1] Write failing tests in new `server/modules/heroes/equipment.test.ts`: equip, swap in the same slot, unequip, `INVENTORY_FULL`, item not carried, empty slot, summed modifiers
- [x] T013 [US1] Implement `equip`, `unequip` and `wornModifiers` (catalogue and item registry passed in) in new `server/modules/heroes/equipment.ts`; export from `server/modules/heroes/index.ts`
- [x] T014 [US1] Write a failing test in `server/modules/heroes/heroes.test.ts` that defeat drops worn and carried ids and empties `equipment`, then implement it in `defeatHero` in `server/modules/heroes/hero.ts`
- [x] T015 [US1] Write failing tests in new `server/application/match/equipment.test.ts` (foreign or inactive hero, hero in a battle, allowed after `turn.ready`, rejected command leaves state unchanged) and in `server/application/game/parse-envelope.test.ts`
- [x] T016 [US1] Add `hero.equip` and `hero.unequip` from contracts/protocol.md to `shared/client-to-server/commands.ts`, parse them in `server/application/game/parse-envelope.ts`, handle them in new `server/application/match/equipment.ts`, route them in `server/application/match/execute-command.ts`
- [x] T017 [US1] Write failing tests in `server/modules/battle/{stack,damage,initiative,movement}.test.ts` for health, speed and initiative changes and the clamps in research.md section 3, including a wiped stack with a health bonus
- [x] T018 [US1] Add data-model.md `BattleStack` changes in `server/modules/battle/stack.ts`, add `effectiveProfile` and use it for every profile lookup in `server/modules/battle/{battle-state,damage,initiative,actions,advance-battle}.ts`; export it from `server/modules/battle/index.ts`
- [x] T019 [US1] Write failing tests in `server/application/battle/battle-flow.test.ts` and `project-battle.test.ts`: worn values reach the stacks, legal moves use the changed speed, settlement experience uses changed health, both players see effective values
- [x] T020 [US1] Apply `wornModifiers` plus level bonuses in `server/application/battle/start-battle.ts`; use effective values in `settle-battle.ts` (health before the battle) and `project-battle.ts`; add `unitHealth`, `speed`, `initiative` to `BattleStackView` in `shared/common/battle.ts`
- [x] T021 [P] [US1] Show the effective values in `client/features/battle/battle-details.ts` instead of the base balance, with a test in `battle-details.test.ts`
- [x] T022 [US1] Write a failing test in `server/application/match/combat.test.ts` for positive and negative changes in formula fights, then implement research.md section 4 in `contender()` in `server/application/match/attack.ts` and `scaleOf` in `fight.ts`
- [x] T023 [US1] Write a failing test in `server/application/match/turn-change.test.ts` (new movement applies only at renewal, minimum 1), then implement research.md section 5 in `server/application/match/change-turn.ts`

**Checkpoint**: all effects work on the server.

## Phase 4: User Story 2 - See the hero in the hero view (P2)

**Goal**: a silhouette with six slots, the inventory and the totals; artifacts on the map are named.
**Independent test**: open the view of a hero with worn and carried artifacts; each appears in its
place with its changes, and equip and unequip update it.

- [x] T024 [US2] Write failing tests in `server/application/match/project-player.test.ts` and `hidden-information.test.ts`: own artifact type ids present, type on visible item and camp tiles only, no equipment or ids of the opponent
- [x] T025 [US2] Add `OwnPlayerView.artifacts` and `artifactType` from contracts/protocol.md to `shared/common/{player-view,entities}.ts` and fill them in `server/application/match/project-player.ts`
- [x] T026 [US2] Add an `artifactOf(typeId)` lookup in `client/app/display-balance.ts` and a label helper for name, slot, level and changes in `client/ui/labels.ts`
- [x] T027 [P] [US2] Show name, slot and level, without changes, for artifact and artifact-camp tiles in `client/features/heroes/selection-view-model.ts` and `client/features/map/map-drawing.ts`, with tests beside them
- [x] T028 [P] [US2] Write `client/features/heroes/hero-view-model.ts` and `hero-view-model.test.ts`: six slots, carried artifacts, summed changes, which actions are enabled and why not
- [x] T029 [US2] Build `client/features/heroes/hero-screen.ts` (simple silhouette and six slots, portrait phone layout, styles beside the existing ones) and export it from `client/features/heroes/index.ts`
- [x] T030 [US2] Add the "Hero" action in `client/features/heroes/selection-view-model.ts` and wire opening, closing, equip and unequip in `client/app/ui-controller.ts` and `client/app/overlay.ts`, with a test in `ui-controller.test.ts`
- [x] T031 [US2] Show the hero's own movement maximum instead of `movementPerTurn` in `client/features/heroes/selection-view-model.ts` and `client/features/hud/hud-view-model.ts`, with tests

**Checkpoint**: the feature is playable on a phone.

## Phase 5: User Story 3 - Pass artifacts between heroes (P3)

**Goal**: carried artifacts move in the exchange, by name, with a limit of 6.
**Independent test**: two adjacent heroes exchange one carried artifact and the receiver equips it.

- [x] T032 [US3] Add tests in `server/application/match/town-and-exchange.test.ts` and `conservation.test.ts`: a worn id cannot be transferred, limit 6, garrison refused, no id lost or duplicated by equip, swap or exchange
- [x] T033 [US3] Show artifact names, slot and level instead of `Item n` in `client/features/heroes/exchange-form.ts`, with tests in `exchange-form.test.ts`

## Phase 6: Polish

- [x] T034 [P] Update scope, contracts and the items rules in `docs/05_implementation_plan.md`
- [x] T035 [P] Add `hero.equip` and `hero.unequip` to the random commands in `server/tests/support/random-command.ts`
- [x] T036 Run `npm run check` and `npm run build` from the root `package.json`
- [ ] T037 Run the two-phone scenario in quickstart.md and record the result in `docs/10_implementation_progress.md`
- [x] T038 Have a reviewer with fresh context compare the diff with plan.md and fix confirmed problems

## Dependencies

- Phase 1, then Phase 2, then US1.
- US2 needs US1 (commands and `Hero.equipment`).
- US3 needs US1; T033 also needs T025 and T026 from US2.
- Polish comes last.

Story tasks that share `attack.ts`, `entities.ts` or `selection-view-model.ts` run in ID order.

## Parallel opportunities

- US1: T021 can run beside T022 and T023 once T020 is done.
- US2: T027 and T028 after T026.
- Polish: T034 and T035.

The server work is mostly a chain, so parallel work saves little.

## Implementation strategy

1. Phases 1 and 2: artifacts exist on maps. The game stays playable.
2. US1: rules work and are tested. **MVP on the server.**
3. US2: players can use it. **First version worth a playtest.**
4. US3, then polish.

Commit after each phase.
