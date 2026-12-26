# Implementation Plan: Hero Equipment and Artifacts

**Branch**: `claude/hero-equipment-system-309c07` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

## Summary

Collected items become artifacts with a slot, a level and stat changes. Heroes wear up to six and
carry six more. Worn artifacts change unit damage, defense, health, speed and initiative, and hero
movement. Maps place level-1 artifacts in start zones and level-2 in neutral zones; neutral-zone
camps may reward a level-3 one. All rules run on the server.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js >= 22.18
**Primary Dependencies**: Express, Colyseus, Phaser, Vite; no new ones
**Storage**: RAM only
**Testing**: Vitest; domain tests next to the code, integration tests in `apps/server/src/tests/integration`
**Target Platform**: Node server on a LAN, phone browser in portrait
**Project Type**: npm monorepo, modular monolith
**Performance Goals**: none new; at most 12 artifacts per hero
**Constraints**: server authority, Fog of War, validated balance config
**Scale/Scope**: two players, 18 artifact types

## Constitution Check

| Principle                        | Status           | Notes                                                                                              |
| -------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| I. Server authority, hidden data | Pass             | Equipment is only in `ownPlayer`; a map artifact's type is sent only for visible tiles.            |
| II. Modular monolith             | Pass             | No new module; equipment rules join `modules/heroes`. The catalogue is passed in, not imported.    |
| III. Smallest change             | Pass             | Existing pickup, drop, exchange, battle and map generation paths are extended.                     |
| IV. Tested behavior              | Pass             | Each FR gets a domain test.                                                                        |
| V. Strict types, explicit errors | Pass             | New commands return `Result` violations.                                                           |
| POC: protected areas             | Pass with action | Protocol, balance and scope change as the owner decided; record in `docs/08` section 1.7 and `05`. |

Re-check after design: unchanged. The project owner approved the artifact names and values in
[data-model.md](data-model.md) on 2026-12-26; they are still to be recorded in `docs/08`.

## Project Structure

Documents: `plan.md`, [research.md](research.md), [data-model.md](data-model.md),
[contracts/protocol.md](contracts/protocol.md), [quickstart.md](quickstart.md).

```text
packages/shared/src/protocol/   equipment fields, two commands, artifact ids in views
apps/server/src/
  config/                       artifact catalogue, map counts, inventory 6, validation
  modules/heroes/equipment.ts   new: equip, unequip, summed modifiers
  modules/battle/               health, speed, initiative changes per stack
  modules/world/generation/     artifacts by level and zone, camp artifact
  application/match/            equip commands, formula bonus, movement renewal, camp reward, view
  application/battle/           apply modifiers at start and settlement, show effective values
  application/game/             parse the two commands
apps/client/src/features/
  heroes/                       hero screen (new), exchange names, movement maximum
  map/, battle/                 artifact description on tiles, effective unit values
docs/05, docs/08                updated rules
```

## Delivery order

1. **Equip and effect** (US1): catalogue, hero fields, commands, damage and defense, defeat drop.
2. **Other stats** (US1): health, speed, initiative in battles; movement at renewal.
3. **Map supply**: levels by zone, camp artifact, what a player sees on a tile.
4. **Hero screen** (US2).
5. **Exchange** (US3): artifact names, limit of 6.
6. Docs, `npm run check`, `npm run build`, a two-phone playthrough.

## Risks

- Map generation draws more random numbers, so tests that depend on a seed's exact layout may need
  new expected values.
- Health bonuses change unit counts and the experience sum at settlement; both need tests.

## Complexity Tracking

No violations.
