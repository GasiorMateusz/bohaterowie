---
description: 'Task list for tactical hex combat between players'
---

# Tasks: Tactical Hex Combat Between Players

**Input**: Design documents from `specs/001-tactical-combat/`: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/battle-protocol.md](contracts/battle-protocol.md), [quickstart.md](quickstart.md)

**Tests**: Included. Constitution IV makes a test for every new behavior mandatory. Within a story, write the tests first and see them fail.

**Organization**: Tasks are grouped by user story. All paths are relative to the repository root.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with the neighbouring [P] tasks (different files, no dependency between them)
- **[Story]**: US1–US4 from spec.md

## Decisions that fill gaps in the design documents

These apply to every task below. Where they add to data-model.md, T041 writes them back.

1. **Battlefield shape**: axial cells in a rectangle of `size` columns and `size` rows, flat-top, odd columns shifted half a hex down. On the wire `x` is `q` and `y` is `r`, so coordinates are never negative and the existing `readCoord` in `parse-envelope.ts` works. Attacker zone is column `q = 0`, defender zone is column `q = size - 1`.
2. **Step-by-step battle movement (FR-014a)** needs state that data-model.md does not list: `BattleStack.route` (`{ path, stepsLeft, targetStackId? } | null`), `Battle.routeOrder` (stack ids in command-acceptance order) and `Battle.rngState`. A level cannot close while a route is running.
3. **Strike back once per round (FR-011a)** needs `BattleStack.hasStruckBack`, reset with `hasActed`.
4. **Wait is built in US1**, not US3: without it a boxed-in stack would stall the battle.
5. **Import direction**: `application/battle` reaches match helpers only through `apps/server/src/application/match/consequences.ts`, which must never import `application/battle`. `modules/battle` imports nothing from `application`, transport or other frameworks.

---

## Phase 1: Setup (Shared Contracts)

**Purpose**: Configuration and protocol types that everything else compiles against

- [x] T001 [P] In `apps/server/src/config/balance.ts`, add a `battle` block to `UnitBalance` (discriminated by `attackType: 'melee' | 'ranged'`; `health`, `defense`, `speed`, `initiative`, `damageStrength`; `range` for ranged only) and a top-level `battle` block to `BalanceConfig` (`battlefieldSize`, `obstaclePercent`, `defendBonus`, `missPercent`, `criticalPercent`, `criticalDamagePercent`, `roundLimit`, `maxGenerationAttempts`). Set the unit values from the table in spec.md "Assumptions" and the defaults 8, 15, 1, 10, 10, 150, 30, 50. Keep `strength` and `combat` unchanged; comment that the battle values are proposals awaiting owner approval.
- [x] T002 In `apps/server/src/config/validate-balance.ts`, validate every field added in T001 with its full path in the message: integers; `initiative` 0..5; `health`, `damageStrength`, `speed`, `range`, `roundLimit`, `maxGenerationAttempts` at least 1; `defense` and `defendBonus` at least 0; percents 0..99 for obstacles and 0..100 otherwise; `missPercent + criticalPercent ≤ 100`; `criticalDamagePercent ≥ 100`; `battlefieldSize` at least the number of unit types and at least 2. Add one rejection test per rule to `apps/server/src/config/validate-balance.test.ts`.
- [x] T003 [P] Create `packages/shared/src/protocol/common/battle.ts` with `BattleSide`, `BattleAction`, `BattleView`, `BattleStackView` exactly as in contracts/battle-protocol.md (types only), and export it from `packages/shared/src/index.ts`.
- [x] T004 In `packages/shared/src/protocol`: add the `battle.act` command to `client-to-server/commands.ts`, add `BattleEndedMessage` to `ServerMessage` in `server-to-client/messages.ts`, add optional `battle?: BattleView` to `PlayerView` in `common/player-view.ts`, and add `battle?: string` (JSON, empty string without a battle) to `WirePlayerView` in `common/room.ts`. Depends on T003.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure battle domain primitives, match state and command plumbing

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T005 [P] Create `apps/server/src/modules/battle/hex-geometry.ts` (six axial neighbours, distance `(|dq| + |dr| + |dq + dr|) / 2`, in-bounds check for data-model.md `Battlefield.size`) with `hex-geometry.test.ts`.
- [x] T006 Create `apps/server/src/modules/battle/battlefield.ts` (type with data-model.md `Battlefield.size`, `Battlefield.cells`, `Battlefield.impassable`, `Battlefield.startZones`; passability queries) and `generate-battlefield.ts` (start hexes on the two side columns for each stack from an injected `RandomSource` of `apps/server/src/kernel`; no obstacles yet), with `generate-battlefield.test.ts`. Depends on T005.
- [x] T007 [P] Create `apps/server/src/modules/battle/stack.ts` with the stack type: data-model.md `BattleStack.id`, `BattleStack.side`, `BattleStack.unitTypeId`, `BattleStack.count`, `BattleStack.health`, `BattleStack.position`, `BattleStack.hasActed`, `BattleStack.isDefending`, plus `hasStruckBack` and `route` (decisions 2 and 3); building a stack from an army stack; applying damage and removing dead stacks. Define the unit parameters as a domain input type so the module does not import `config`. Add `stack.test.ts` including overkill and a partly wounded unit.
- [x] T008 [P] Create `apps/server/src/modules/battle/initiative.ts`: derive the actable stacks and close levels per data-model.md "Initiative schedule" for `Battle.level` (5 down to 0, empty levels skipped) and `Battle.round`, resetting `hasActed` and `hasStruckBack` for a new round, and clearing `isDefending` of a level's stacks when that level opens. A level stays open while one of its stacks has a route. Add `initiative.test.ts` (level with stacks of both sides, stack killed before its level, initiative 0, new round at 5).
- [x] T009 Add `battle: Battle | null` and `battleQueue: readonly WaitingBattle[]` to `apps/server/src/application/match/game-state.ts`; define `Battle` in `apps/server/src/modules/battle/battle.ts` with data-model.md `Battle.id`, `Battle.attacker`, `Battle.defender`, `Battle.battlefield`, `Battle.stacks`, `Battle.round`, `Battle.level`, `Battle.status`, `Battle.result`, plus `routeOrder` and `rngState`, and export the public API from `modules/battle/index.ts`. Initialise the new fields in `create-match.ts` and in the state builders under `apps/server/src/tests/support/`. Depends on T006–T008.
- [x] T010 Create `apps/server/src/application/match/consequences.ts` re-exporting `loseHero`, `enterTile`, `endMatch`, the helpers of `state-access.ts` and the `GameState` type (decision 5). Widen `PrivateMessage.message` in `match-types.ts` to include `BattleEndedMessage`.
- [x] T011 Parse `battle.act` in `apps/server/src/application/game/parse-envelope.ts` (ids through `readId`, paths through `readList` and `readCoord`, fixed key order per action kind) with tests in `parse-envelope.test.ts`; in `apps/server/src/application/match/execute-command.ts` add a `battle.act` case that rejects with `INVALID_PHASE` until T019. Depends on T004.
- [x] T012 Carry the battle view through the transport: `battle` string in `apps/server/src/application/game/player-view.ts` (include it in `looksTheSame`), `apps/server/src/transport/colyseus/room-state.ts`, `write-room-state.ts`, `apps/client/src/network/wire-decoder.ts` (decode, compare in `hasSameContent`) and `apps/client/src/dev/wire-state.ts`. Extend `write-room-state.test.ts` and `wire-decoder.test.ts`. Depends on T004.

**Checkpoint**: `npm run check` passes and the game behaves as before

---

## Phase 3: User Story 1 - Fight an opponent on a battlefield (Priority: P1) 🎯 MVP

**Goal**: A fight between players opens a shared battlefield; stacks move and attack in melee by initiative; survivors and consequences return to the world map

**Independent Test**: With melee-only starting armies, attack one hero with the other, play to the end on two clients, and check survivors and winner on the world map

### Tests for User Story 1

- [x] T013 [P] [US1] Write `apps/server/src/modules/battle/movement.test.ts` and `damage.test.ts`: reach within speed around impassable and occupied hexes; `count × max(1, damageStrength − defense)`; miss, critical rounded down, using a scripted `RandomSource`; one strike back per round.
- [x] T014 [P] [US1] Write `apps/server/src/modules/battle/actions.test.ts` and `battle.test.ts`: wrong side, inactive, already acted, blocked or too long path, non-adjacent target (all leave the battle unchanged); crossing routes resolved in command order; blocked step stops the route; melee follows a moved target and ends without an attack when it cannot reach it; annihilation win; draw at the round limit.
- [x] T015 [P] [US1] Write `apps/server/src/application/battle/battle-flow.test.ts`: hero-vs-hero and hero-vs-town start a battle with no automatic result; empty army or empty garrison follows the existing D11 rules with no battle; second attack is queued; waiting battle cancelled when the target is defeated, no longer adjacent or the attacker is gone; locked heroes and besieged town reject `hero.move`, `army.exchange`, `town.recruit` and `hero.buyBack`; turn does not change while a battle runs or waits; town with a defending hero gives two battles; capture ends the match; surrender and disconnect during a battle.

### Implementation for User Story 1

- [x] T016 [P] [US1] Implement `apps/server/src/modules/battle/movement.ts`: breadth-first reachable hexes within `speed` (FR-016), path validation (adjacent, in bounds, passable, unoccupied) and the next-step route towards a moved target.
- [x] T017 [P] [US1] Implement `apps/server/src/modules/battle/damage.ts` per research.md §5: one `integer(1, 100)` draw per strike for miss or critical, and the once-per-round strike back of a surviving melee target (ranged stacks strike back too).
- [x] T018 [US1] Implement `apps/server/src/modules/battle/actions.ts` and `battle.ts`: start a battle at the highest occupied level; validate and accept `move`, `attack` (melee stacks only; empty path resolves at once) and `wait` per data-model.md "BattleAction", setting `BattleStack.hasActed`; an `advance` function that moves each routed stack one hex in `routeOrder`, follows a moved melee target and resolves the attack on arrival; set `Battle.status` and `Battle.result` for annihilation and round limit; persist `rngState`. Return `Result` violations for invalid input, change nothing then. Export through `index.ts`. Depends on T016, T017.
- [x] T019 [US1] Create `apps/server/src/application/battle/start-battle.ts`, `battle-queue.ts`, `act-in-battle.ts` and `index.ts`: build a battle from heroes or garrison (seed from `GameState.rngState` and write the new state back, id from `rules.createId`); queue attacks in order when one runs; derive locked hero and town ids from battle plus queue; start the next valid waiting battle, dropping invalid ones per data-model.md "Application queue"; cancel participants' routes. `act-in-battle.ts` gives the same answer for an unknown battle or stack id and for an opponent's stack. Depends on T018.
- [x] T020 [US1] Create `apps/server/src/application/battle/settle-battle.ts` per data-model.md "Settlement result": heal survivors into hero army or garrison, `loseHero` for a wiped hero, winner `enterTile` and town capture with `endMatch`, draw leaves the attacker on its tile, start the garrison battle next (ahead of the queue) after beating a hero on the town tile, and produce one `battle.ended` message per player with own and enemy losses. Depends on T019.
- [x] T021 [US1] In `apps/server/src/application/match/attack.ts`, send hero-vs-hero and hero-vs-garrison fights with units on both sides to `application/battle`; keep `fight()` for camps, neutral groups and empty armies. The attacker pays its movement point and stops. Update `combat.test.ts`, `match-result.test.ts`, `hidden-information.test.ts` and `conservation.test.ts` in the same folder where they assume automatic player fights. Depends on T019, T020.
- [x] T022 [US1] Wire the match: `battle.act` in `execute-command.ts` (no `checkTurnIsOpen`; returns settlement messages; call `changeTurnWhenDone`); battle `advance` and settlement inside `advance-routes.ts` (still return the same state when nothing moved); block the turn in `change-turn.ts` while a battle runs or waits; reject locked heroes and town in `start-route.ts`, `exchange-armies.ts` and `town-commands.ts` with `ILLEGAL_ACTION`, after the ownership check. Depends on T021.
- [x] T023 [US1] Add the per-player battle view to `apps/server/src/application/match/project-player.ts` in a new file `project-battle.ts`: all fields of contracts/battle-protocol.md with `viewerSide`, `canAct`, `pendingOpponentStackIds` and server-computed `legal` moves and targets for `canAct` stacks only; stable element order. Test in `project-player.test.ts` that it holds nothing about the opponent beyond the battle. Depends on T022.
- [x] T024 [US1] Add `apps/server/src/tests/integration/battle.test.ts` using the helpers in `tests/integration/support/`: two clients receive the same battlefield, play to the end, receive `battle.ended`; a repeated `requestId` does not apply twice; a client reconnecting mid-battle gets the same round, level and stacks (SC-007). Depends on T023.
- [x] T025 [US1] Client state: handle `battle.ended` in `apps/client/src/session/game-client.ts` and keep a dismissible `battleResults` queue in `session/app-state.ts`; add tests to `game-client.test.ts`. Depends on T012.
- [x] T026 [US1] Create `apps/client/src/features/battle/battle-view-model.ts` and `battle-view-model.test.ts`: round, level, actable and pending stacks, selected stack's reachable hexes and targets, a preview path inside `legal.moves` (for melee, to a hex next to the chosen target; player picks the hex when several work), and the built `battle.act` command. Block sending only when offline or a command is pending, not when the world turn is already ended. Export from `index.ts`. Depends on T012.
- [x] T027 [US1] Add battle selection and the confirm-before-send step (FR-024) to `apps/client/src/app/ui-controller.ts`, resetting when the stack can no longer act; test in `ui-controller.test.ts`. Depends on T026.
- [x] T028 [US1] Create `apps/client/src/features/battle/hex-layout.ts` (pure hex-to-pixel and tap-to-hex, fitting portrait, with `hex-layout.test.ts`), `battle-drawing.ts`, and a thin `apps/client/src/app/scenes/battle-scene.ts` showing impassable hexes, stacks with counts, actable and unacted markers, reachable hexes and targets; switch map and battle scenes in `apps/client/src/app/map-game.ts` and route taps from `map-input.ts`. Depends on T027.
- [x] T029 [US1] Create `apps/client/src/features/battle/battle-hud.ts` (round, level, selected stack, Confirm, Cancel, Wait, rejection notice) and `battle-result-modal.ts` (winner and losses, FR-025); mount both in `apps/client/src/app/overlay.ts`, hide world HUD, town and exchange layers during a battle, and style them in `apps/client/src/style.css`. Depends on T025, T028.
- [x] T030 [US1] Add a `battle` fixture (and `battle-result`) to `apps/client/src/dev/fixtures.ts` and check both in a portrait browser viewport. Depends on T029.

**Checkpoint**: A melee-only battle is playable end to end on two clients

---

## Phase 4: User Story 2 - Shoot with ranged units (Priority: P2)

**Goal**: Archers shoot enemies within range without moving, or move instead

**Independent Test**: With archers, shoot a target in range, try one out of range, and move instead of shooting

- [x] T031 [US2] Add `shoot` tests to `apps/server/src/modules/battle/actions.test.ts`: in range (adjacent included), out of range, through impassable hexes, melee stack shooting, no strike back, ranged stack rejected for `attack`.
- [x] T032 [US2] Implement `shoot` in `apps/server/src/modules/battle/actions.ts` (ranged only, hex distance ≤ `range`, no movement, no strike back) and list range targets in `apps/server/src/application/match/project-battle.ts`. Depends on T031.
- [x] T033 [US2] In `apps/client/src/features/battle/battle-view-model.ts` and `battle-drawing.ts`, let a ranged stack's target tap build a `shoot` command with confirmation and keep hex taps as moves; test in `battle-view-model.test.ts`. Depends on T032.

**Checkpoint**: US1 and US2 work

---

## Phase 5: User Story 3 - Wait or defend (Priority: P3)

**Goal**: A stack can skip its activation or defend until it acts again

**Independent Test**: One stack waits, another defends; attack the defender before and after its next activation

- [x] T034 [US3] Add tests to `apps/server/src/modules/battle/actions.test.ts`: Wait changes only `hasActed` and cannot be repeated; Defend adds `battle.defendBonus` to data-model.md `BattleStack.isDefending` stacks, survives the round change and is gone when the stack's level opens again.
- [x] T035 [US3] Implement `defend` in `apps/server/src/modules/battle/actions.ts` and apply the bonus in `damage.ts`. Depends on T034.
- [x] T036 [US3] Add a Defend button to `apps/client/src/features/battle/battle-hud.ts` and a defending marker in `battle-drawing.ts`; test the command in `battle-view-model.test.ts`. Depends on T035.

**Checkpoint**: All five actions work

---

## Phase 6: User Story 4 - Varied and configurable battles (Priority: P4)

**Goal**: Random impassable hexes; all parameters changeable in one configuration

**Independent Test**: Compare obstacle layouts of several battles; change a unit's speed and initiative and restart the server

- [x] T037 [US4] Extend `apps/server/src/modules/battle/generate-battlefield.test.ts`: over 1,000 seeds every field has a path between the side columns and no stack on an impassable hex (SC-004); same seed gives the same field; exhausted attempts give an explicit error.
- [x] T038 [US4] In `apps/server/src/modules/battle/generate-battlefield.ts`, place `battle.obstaclePercent` impassable hexes, check the path with the passability rules of `movement.ts`, retry up to `battle.maxGenerationAttempts`, then fail explicitly (research.md §2); make `application/battle/start-battle.ts` surface that failure without changing state. Depends on T037.
- [x] T039 [US4] Add a test to `apps/server/src/application/battle/battle-flow.test.ts` that non-default speed, initiative, battlefield size and defend bonus change battle behavior with no code change (SC-005), and make `apps/client/src/features/battle/hex-layout.ts` fit any configured size. Depends on T038.

**Checkpoint**: All user stories work

---

## Phase 7: Polish & Cross-Cutting Concerns

- [x] T040 [P] Update `docs/08_execution_plan.md` (D8, D10, D15, the combat formula now applies to neutral fights only, battle values and protocol), `docs/05_implementation_plan.md` (scope, contracts, UI) and `docs/10_implementation_progress.md`.
- [x] T041 [P] Add decisions 1–3 of this file to `specs/001-tactical-combat/data-model.md` and `research.md`.
- [x] T042 Run `npm run check` and `npm run build` from the repository root and fix failures in this feature.
- [ ] T043 Run the steps in `specs/001-tactical-combat/quickstart.md` on two phones, including the 1-second (SC-002), 5-minute (SC-003) and "who still has to act" (SC-006) checks; record the results in `docs/10_implementation_progress.md`.
- [x] T044 Get the project owner's approval of the battle unit values (plan.md open decision 1) and record it in `docs/08_execution_plan.md`; merge is blocked until then.
- [x] T045 Have a reviewer with fresh context compare the diff with `specs/001-tactical-combat/plan.md`, fix confirmed problems (constitution, Development Workflow).

---

## Dependencies & Execution Order

```text
Setup (T001–T004) → Foundational (T005–T012) → US1 (T013–T030)
                                                  ├── US2 (T031–T033) ─┐
                                                  ├── US3 (T034–T036) ─┼── Polish (T040–T045)
                                                  └── US4 (T037–T039) ─┘
```

- US2, US3 and US4 each depend only on US1. US2 and US3 both edit `actions.ts` and the battle client files, so run them one after the other; US4 can run beside either.
- Within US1: server chain T016–T017 → T018 → T019 → T020 → T021 → T022 → T023 → T024; client chain T025 and T026 → T027 → T028 → T029 → T030. The client chain needs only Phase 2.
- T044 can be asked for at any time; do not wait for the end.

## Parallel Examples

- **Setup**: T001 and T003.
- **Foundational**: T005, T007, T008.
- **US1**: tests T013, T014, T015; then T016 and T017; the client chain beside the server chain.
- **US2**: none; T031–T033 are sequential.
- **US3**: none; T034–T036 are sequential.
- **US4**: none inside the story; it can run beside US2 or US3.
- **Polish**: T040 and T041.

## Implementation Strategy

1. **MVP**: Phases 1–3. Stop and validate US1 with melee-only starting armies. In this state archers can move, wait and strike back but cannot shoot, and the battlefield has no obstacles.
2. Add US2, validate, then US3, then US4.
3. Finish with Phase 7. The feature is not releasable before T044.
4. Work on a feature branch (the checkout is currently `master`); commit after each task or logical group.

## Notes

- The new protocol fields, synchronized schema field and replacement of automatic player fights are changes that `AGENTS.md` reserves for owner agreement; spec.md and plan.md cover them, only the unit values are still open.
