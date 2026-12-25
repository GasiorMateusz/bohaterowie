# Implementation Plan: Hero Experience and Levels

**Branch**: `003-hero-experience-leveling` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

## Summary

Heroes earn experience from every fight, level up to 200, and spend 2 points per level on damage and defense. A retreating hero now survives and moves back. All rules run on the server.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js >= 22.18
**Primary Dependencies**: Express, Colyseus, Phaser, Vite; no new ones
**Storage**: RAM only
**Testing**: Vitest; deterministic domain tests, integration tests in `apps/server/src/tests/integration`
**Target Platform**: Node server on a LAN, phone browser in portrait
**Project Type**: npm monorepo, modular monolith
**Performance Goals**: none new; the work per fight is constant-size
**Constraints**: server authority, Fog of War, validated balance config
**Scale/Scope**: two players, 3 unit types

## Constitution Check

| Principle                        | Status           | Notes                                                                                                                |
| -------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| I. Server authority, hidden data | Pass             | New hero fields only in `ownPlayer`; battle values only to the two participants.                                     |
| II. Modular monolith             | Pass             | No new module. Retreat movement sits in `application/match`, exported via `consequences.ts`.                         |
| III. Smallest change             | Pass             | Existing combat, battle and protocol paths are extended.                                                             |
| IV. Tested behavior              | Pass             | Each FR gets a domain test.                                                                                          |
| V. Strict types, explicit errors | Pass             | New command returns `Result` violations.                                                                             |
| POC: protected areas             | Pass with action | Retreat, visibility and balance change as the owner decided in the spec; `docs/08_execution_plan.md` must record it. |

Re-check after design: unchanged.

## Project Structure

Documents: `plan.md`, [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md).

```text
packages/shared/src/protocol/      contract changes
apps/server/src/
  config/                          heroes block and validation
  modules/heroes/experience.ts     new: gain, level, assign
  modules/combat/                  optional strength scale per side
  modules/battle/                  stack bonuses
  application/match/               formula awards, trails, new retreat.ts, assign command
  application/battle/              snapshot bonuses, award and retreat at settlement
  application/game/                parse the new command
apps/client/src/features/          hero panel, assign buttons, results, unit details, retreat hint
```

## Delivery order

1. Experience and levels (US1, US2 awards, US3): domain rules, config, formula and battle awards, display.
2. Retreat survival and movement (US2).
3. Statistics (US4): assignment, battle bonuses, formula bonus, visibility.

## Complexity Tracking

No violations.
