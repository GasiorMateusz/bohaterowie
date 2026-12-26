# Implementation Plan: Town Buildings

**Branch**: `claude/speckit-clarify-town-b67350` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

## Summary

Towns get a Townhall (3 levels) and one building per unit type (2 levels). Unit buildings replace the free weekly growth; the Townhall adds daily Gold. One new command, `town.build`, decided by the server, one purchase per town per day. Buildings are bought in the Recruitment tab after a confirmation. See [research.md](research.md), [data-model.md](data-model.md) and [contracts/protocol.md](contracts/protocol.md).

## Technical Context

**Language/Version**: TypeScript (strict), Node.js

**Primary Dependencies**: Express, Colyseus, Phaser, Vite; no new ones

**Storage**: N/A (match state in RAM)

**Testing**: The workspaces' existing test runner; `npm run check`, `npm run build`

**Target Platform**: Node.js server; Android Chrome, portrait

**Project Type**: Mobile web game, npm monorepo

**Performance Goals**: No change

**Constraints**: Server authoritative; no hidden opponent data

**Scale/Scope**: Two players per match; four buildings per town

## Constitution Check

Checked before research and again after design.

| Principle                                            | Status                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| I. Server authority, hidden information              | Pass: rules on the server; `builtToday` withheld from the opponent; rejections change nothing          |
| II. Modular monolith                                 | Pass: existing `settlement` module, through its `index.ts`; `shared` gets types only                   |
| III. Smallest change                                 | Pass: no new module, error code or dependency; `growRecruits` unchanged                                |
| IV. Tested behavior                                  | Pass: tests listed below                                                                               |
| V. Strict types, explicit errors                     | Pass                                                                                                   |
| POC constraints (balance, UX, schema need the owner) | Pass: owner gave the feature, confirmed the values and the screen placement; no Colyseus schema change |

No violations.

## Source changes

```text
packages/shared/src/protocol/
  common/ids.ts, entities.ts, player-view.ts   BuildingId, Town.buildings, OwnTown
  client-to-server/commands.ts                 town.build

apps/server/src/
  config/balance.ts, validate-balance.ts       buildings block
  modules/settlement/build.ts (new)            build, half-week bonus, Townhall income
  modules/settlement/town.ts, index.ts         createTown starts with no buildings
  application/game/parse-envelope.ts           parse town.build
  application/match/
    town-commands.ts, execute-command.ts       ownership, turn and siege checks
    create-match.ts, game-state.ts             OwnTown
    change-turn.ts                             reset builtToday, add Townhall Gold
    project-player.ts, unit-order.ts           strip builtToday, stable key order

apps/client/src/
  features/settlement/town-view-model.ts       building rows, reasons
  features/settlement/town-screen.ts           Townhall card, Build/Cancel/Confirm
  app/ui-controller.ts, overlay.ts             pending confirmation
  dev/fixture-view.ts                          new Town fields
  style.css                                    only if the cards need it

docs/05_implementation_plan.md, docs/08_execution_plan.md (D1 and 1.2), README.md
```

## Tests

- `settlement.test.ts`: level 1 half bonus rounded up (archers 3), level 2 adds nothing to the pool, highest level, second purchase of the day, too little Gold or Wood leaves state unchanged.
- `town-and-exchange.test.ts`: `town.build` refusals (enemy town, unknown building including `constructor`, Ready, siege).
- `turn-change.test.ts`: daily reset, Townhall income from the next turn, week growth and cap.
- `create-match.test.ts`, `balance.test.ts`, `validate-balance.test.ts`: empty start and balance rules.
- `project-player.test.ts`, `hidden-information.test.ts`: no `builtToday` for the enemy; unseen buildings change nothing.
- `parse-envelope.test.ts`; `random-command.ts` and `conservation.test.ts`: include `town.build`.
- Client: `town-view-model.test.ts`, `ui-controller.test.ts`: reasons, cancel, confirm sends once.

Existing tests that rely on a starting recruit pool need a town with buildings built in their setup.

## Order of work

1. Contract, balance, settlement rules and their tests.
2. Match use cases, projection, income and reset.
3. Client view model and screen.
4. Documents and [quickstart](quickstart.md).

Steps 1 and 2 do not type-check apart from each other (removed balance fields, new `Town` fields), so they land together.
