# Implementation Plan: Unit Experience and Levels

**Branch**: `claude/unit-exp-leveling-f35c4a` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

## Summary

A unit stack gets a total experience value. After every fight the surviving stacks share the same amount the hero earns. The average per unit gives level 0 to 3, which boosts tactical battle values and formula strength. See [research.md](research.md), [data-model.md](data-model.md) and [contracts/protocol.md](contracts/protocol.md).

## Technical Context

**Language/Version**: TypeScript (strict), Node.js

**Primary Dependencies**: Express, Colyseus, Vite, Phaser; no new ones

**Storage**: match state in RAM

**Testing**: the existing unit and integration tests (`npm run check`)

**Target Platform**: local server, mobile browser client

**Project Type**: npm monorepo (server, client, shared)

**Performance Goals**: none new; the work is a few operations per stack per fight

**Constraints**: server authoritative; no hidden data to the opponent

**Scale/Scope**: two players, three unit types

## Constitution Check

| Principle                                                          | Result                                                                                                                                                                 |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Server authority, hidden information                            | Pass. Rules stay on the server; `orderStacks` strips experience from everything the opponent gets.                                                                     |
| II. Module boundaries                                              | Pass. The rules go into the `heroes` module, which owns armies, and are used through its `index.ts`. No new module; `combat` receives weights and gains no dependency. |
| III. Smallest change                                               | Pass. No new layer, command or dependency.                                                                                                                             |
| IV. Tested behavior                                                | Pass. Scenarios in [quickstart.md](quickstart.md).                                                                                                                     |
| V. Strict types                                                    | Pass.                                                                                                                                                                  |
| POC constraints (protocol, balance, UX need the owner's agreement) | Pass. The owner asked for the feature and chose the boosts, merging and formula effect. Thresholds are proposals to confirm.                                           |

Re-checked after design: unchanged.

## Project Structure

```text
packages/shared/src/protocol/
  common/entities.ts              stack fields
  common/battle.ts                level, speed
  server-to-client/messages.ts    ownUnitExperience
apps/server/src/
  config/balance.ts, validate-balance.ts     unitExperience block
  modules/heroes/unit-experience.ts          new: level, fight share, transfer share
  modules/heroes/army.ts, exchange.ts        keep experience on merge and transfer
  modules/combat/resolve-combat.ts           weight per stack
  modules/battle/stack.ts, actions.ts, advance-battle.ts   level, speedBonus
  application/match/fight.ts                 award in formula fights
  application/match/project-player.ts        owner's level fields
  application/match/unit-order.ts            strip opponent data
  application/battle/start-battle.ts         level boosts
  application/battle/project-battle.ts       view level and speed
  application/battle/settle-battle.ts        award after battles
apps/client/src/
  ui/labels.ts                               level in army text
  features/heroes, features/settlement       level and experience needed
  features/battle                            details and result messages
docs/08_execution_plan.md                    section 1.6
```

**Structure Decision**: the existing layout; one new file.

## Implementation Order

1. Balance block, validation and docs section 1.6.
2. Level and share rules with tests; keep experience on merge and transfer.
3. Awards in both kinds of fight.
4. Boosts in formula and tactical fights.
5. Projections, messages and the leak test.
6. Client display.

## Risks

- `army.ts` rebuilds stacks from counts, so any path that misses the new field silently drops experience. Tests cover recruit, camp reward, exchange and both fight kinds.
- Existing tests that compare whole armies after a fight will need the experience added.

## Complexity Tracking

No violations.
