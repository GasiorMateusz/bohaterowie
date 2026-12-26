# Implementation Plan: Game Settings in the Lobby

**Branch**: `004-lobby-game-settings` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

## Summary

Either player can change map and pacing values in a new lobby tab. The server validates and holds them, turns them into the balance configuration of the next match, and shows them to both players. The match rules keep reading `balance` and do not change. Two fixes in map generation make every allowed setting work ([research.md](research.md), R1 and R2).

## Technical Context

**Language/Version**: TypeScript (strict), Node.js >= 22.18
**Primary Dependencies**: Express, Colyseus, Phaser, Vite; no new ones
**Storage**: RAM only
**Testing**: Vitest; domain tests next to the code, integration tests in `apps/server/src/tests/integration`
**Target Platform**: Node server on a LAN, phone browser in portrait
**Project Type**: npm monorepo, modular monolith
**Performance Goals**: match starts within 2 s at any setting; a change reaches the other phone within 1 s
**Constraints**: server authority, Fog of War, validated balance configuration
**Scale/Scope**: two players, 14 adjustable values, one new lobby tab

## Constitution Check

| Principle                        | Status           | Notes                                                                                                                                       |
| -------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Server authority, hidden data | Pass             | The server validates every change; settings are public and hold no hidden data.                                                             |
| II. Modular monolith             | Pass             | No new module. Settings are a configuration concern plus a lobby use case in `application/game`.                                            |
| III. Smallest change             | Pass             | Rules read `balance` as before.                                                                                                             |
| IV. Tested behavior              | Pass             | See [quickstart.md](quickstart.md).                                                                                                         |
| V. Strict types, explicit errors | Pass             | Only `MapGenerationError` is caught.                                                                                                        |
| POC: protected areas             | Pass with action | Protocol, lobby UX and balance overrides change. The owner accepts this by approving spec and plan; `docs/05` and `docs/08` must record it. |

Re-check after design: unchanged.

## Project Structure

Documents: `plan.md`, [research.md](research.md), [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md).

```text
packages/shared/src/protocol/
  common/match-settings.ts          new DTO
  common/room.ts, client-to-server/, server-to-client/   additions
apps/server/src/
  config/match-settings.ts          new: limits, defaults, validate changes, apply to balance
  config/balance.ts, validate-balance.ts   map.objectLevels, map.artifacts
  modules/session/                  clear readiness on a settings change
  modules/world/generation/         contents by level, redraw (R2), obstacle clamp (R1), MapGenerationError
  application/game/                 parse and run lobby commands, settings store, engine per match,
                                    start failure, maximum path length for a 32 x 32 map
  transport/colyseus/               schema fields, shared settings store
apps/client/src/
  features/lobby/                   tabs, settings view model and panel
  session/, network/                decode, revision handling, start failure
  app/display-balance.ts, overlay.ts   match values for in-game screens
  dev/                              fake gateway and fixtures
docs/05, docs/08                    record the change
```

## Delivery order

1. Generation fixes (R1, R2) with tests. Independent of the rest.
2. Turn limit and map size end to end: contract, config, session, lobby tab (US1).
3. Shared settings: revision, readiness reset, reset to defaults (US2).
4. Map content settings and start failure (US3).
5. Rule settings, in-game values, documentation (US4).

Steps 2 and 3 ship together: without the revision check, step 2 alone could start a match with unseen settings.

## Complexity Tracking

No violations.
