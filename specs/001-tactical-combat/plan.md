# Implementation Plan: Tactical Hex Combat Between Players

**Branch**: `001-tactical-combat` (spec directory; the git branch currently checked out is `master`) | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-tactical-combat/spec.md`

## Summary

Fights between two players (hero against hero, hero against a town garrison) stop being resolved automatically. Each such fight becomes a **battle** on a randomly generated 8 × 8 hex battlefield. Stacks act by initiative level (5 → 0 each round), with one activation per stack per round. The server validates every action, decides all randomness from a seed, and returns the survivors to the world map when the battle ends.

Neutral camps and neutral groups keep automatic resolution through the existing `modules/combat` (`resolveCombat`).

Technical approach:

- A new pure domain module `modules/battle` holds the hex geometry, battlefield generation, initiative order, stack rules, and action resolution. It has no I/O and no framework imports.
- An application use case `application/battle` connects a battle to the match: it starts a battle when a hero steps onto an enemy hero or town, queues and locks heroes, blocks turn end, and applies the outcome through the existing consequences (`loseHero`, `enterTile`, `endMatch`).
- Battle parameters live in the existing validated `BalanceConfig`.
- Protocol additions go in `packages/shared`, and the player view adapter projects a battle only to its two participants.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js >= 22.18

**Primary Dependencies**: server: Express 5, Colyseus 0.18 with `@colyseus/schema` 5; client: Phaser 3.90, Vite 8, `@colyseus/sdk` 0.18; shared: TypeScript types only

**Storage**: none. Match and battle state live in RAM (POC constraint). No persistence changes.

**Testing**: Vitest 5 (`npm test` per workspace). Domain tests are deterministic with an injected seeded random source and clock. Integration tests stay in `apps/server/src/tests/integration`.

**Target Platform**: Node.js server on a LAN; browser client in portrait orientation on phones

**Project Type**: modular-monolith web game (npm workspaces: `apps/server`, `apps/client`, `packages/shared`)

**Performance Goals**: a confirmed battle action reaches both clients within 1 s on a stable LAN (SC-002). A battle between starting armies completes in under 5 minutes of play (SC-003). Battlefield generation and action validation are O(64 hexes) per call.

**Constraints**:

- Server authority; no battle rule on the client or in `packages/shared` (AGENTS.md, constitution I).
- No hidden opponent data outside the battle view. Battle contents are visible only to the two participants (FR-022).
- Battle parameters are one validated configuration (FR-026, constitution POC constraints).
- Reconnection within 60 s continues the same battle (SC-007); the existing reconnect window is unchanged.
- Rejected commands change nothing (FR-021, constitution I).

**Scale/Scope**: two players, at most one active battle at a time plus a queue of waiting battles, a 64-hex battlefield, 3 unit types today (militia, archer, knight), up to 30 rounds per battle.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

**Initial check (before research)**

| Principle                                                                                                      | Status                       | Notes                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Server authority and hidden information                                                                     | Pass                         | All battle rules, RNG and turn order run on the server. The battle view is filtered per player and never sent in shared state.                                                                                                                                                                  |
| II. Modular monolith with public APIs                                                                          | Pass with note               | A new `modules/battle` domain is justified: battles have their own rules (hex grid, initiative, stacks) that do not fit `world`, `heroes` or `combat`. `modules/combat` stays for neutral fights. Dependencies are one-way: `application/match` → `modules/battle`; battle never imports match. |
| III. Single responsibility, smallest change                                                                    | Pass                         | Splitting by responsibility: geometry, generation, initiative, actions, damage, and application wiring each get their own file.                                                                                                                                                                 |
| IV. Tested behavior                                                                                            | Pass (planned)               | Each FR and edge case from the spec maps to a deterministic domain test; integration tests cover two-client flow and reconnect.                                                                                                                                                                 |
| V. Strict types, explicit errors                                                                               | Pass (planned)               | Actions are discriminated unions; invalid actions return `Result` errors; no broad `catch`.                                                                                                                                                                                                     |
| POC: balance in one validated config                                                                           | Pass (planned)               | Battle parameters extend `BalanceConfig` and are validated at start.                                                                                                                                                                                                                            |
| POC: do not change server authority, schema, Fog of War, session storage, reconnect, balance without agreement | **Needs owner confirmation** | The spec explicitly replaces the automatic player-vs-player fight (D8, D10, D15 and the combat formula as applied to players). The new battle unit values are only proposals in the spec. See Open decisions.                                                                                   |
| Governance: docs updated with behavior changes                                                                 | Planned                      | `docs/08_execution_plan.md` (D8, D10, D15, combat formula) and `docs/05_implementation_plan.md` are updated in the implementation phase.                                                                                                                                                        |

**Post-design re-check**

Re-checked after `research.md`, `data-model.md` and `contracts/battle-protocol.md`. The same results apply. No gate fails. The single open item is the owner confirmation of battle balance values, which is recorded below and does not block the design.

## Open decisions

1. **Battle unit values**: the spec table (militia 10 HP / 2 dmg / 1 def / speed 3; archer 8 / 3 / 1 / 2 / range 4; knight 30 / 8 / 4 / 4) is a proposal. It conflicts in spirit with the approved `strength` values in `docs/08` (knight strength 5). Plan: store battle parameters as a `battle` block per unit type in `BalanceConfig`, keep the existing `strength` for neutral fights, and tune both values with the owner. Owner confirmation is needed before merge.
2. **Initiative of an active battle's units vs. world turn**: the spec says the world turn cannot end during a battle (FR-002b). This plan treats a running battle as blocking turn end, using the existing turn module's ready check.
3. **Branch**: the spec directory is `001-tactical-combat` but the working branch is `master`. No branch is created by this plan.

## Project Structure

### Documentation (this feature)

```text
specs/001-tactical-combat/
├── spec.md                       # Feature specification (input)
├── plan.md                       # This file
├── research.md                   # Phase 0 decisions
├── data-model.md                 # Phase 1 entities and rules
├── quickstart.md                 # How to run and validate the feature
├── contracts/
│   └── battle-protocol.md        # Client/server battle commands and views
├── checklists/
│   └── requirements.md
└── tasks.md                      # Created by /speckit-tasks, not by this plan
```

### Source Code (repository root)

```text
packages/shared/src/protocol/
├── client-to-server/commands.ts  # + battle.act command
├── common/battle.ts              # NEW: battle view DTOs and action types (no logic)
└── server-to-client/messages.ts  # + battle.* messages if needed

apps/server/src/
├── config/
│   ├── balance.ts                # + battle block per unit type, battlefield and round limit settings
│   └── validate-balance.ts       # + battle value validation
├── modules/battle/               # NEW domain module (pure, no I/O)
│   ├── index.ts                  # public API
│   ├── hex-geometry.ts           # axial coordinates, neighbours, distance, line of sight not needed
│   ├── battlefield.ts            # battlefield type, cell queries
│   ├── generate-battlefield.ts   # seeded obstacles and start hexes, path check
│   ├── initiative.ts             # round/level scheduler, skipping empty levels
│   ├── stack.ts                  # battle stack state, unit counts, activation flags
│   ├── movement.ts               # reachable hexes within speed, route steps
│   ├── damage.ts                 # damage formula, miss / critical, strike-back rule
│   ├── actions.ts                # validation and application of one action
│   ├── battle.ts                 # Battle aggregate: start, act, end, round limit
│   └── *.test.ts                 # unit tests next to code
├── application/battle/           # NEW use case layer (match integration)
│   ├── start-battle.ts           # create a battle from an attack; queue if one is running
│   ├── battle-queue.ts           # waiting battles in attack order; lock and unlock heroes
│   ├── act-in-battle.ts          # validate and apply battle.act for a player
│   ├── settle-battle.ts          # survivors back to hero/garrison, world consequences
│   └── *.test.ts
├── application/match/           # existing; attack.ts routes hero-vs-hero and hero-vs-town here
│   ├── attack.ts                 # guard fights keep fight(); player fights call application/battle
│   ├── execute-command.ts        # + battle.act dispatch
│   ├── change-turn.ts            # blocked while a battle runs or waits
│   └── project-player.ts         # + per-player battle view
└── transport/colyseus/           # battle schema adapter maps the player view only
```

**Structure Decision**: a single new domain module (`modules/battle`) plus one application use case folder (`application/battle`) that the match calls. `modules/combat` remains for neutral fights. The client gets a battle feature folder under `apps/client/src/features/battle` (already present) with a thin Phaser scene, a view model, and a network adapter. Hex geometry is used only inside `modules/battle`; the client renders hex positions it receives, but it does not compute legal moves as a rule.

## Complexity Tracking

| Violation                                                  | Why Needed                                                                                                                                                            | Simpler Alternative Rejected Because                                                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| New `modules/battle` domain (not part of `modules/combat`) | Battles have their own state machine (rounds, initiative, activations, obstacles). Adding them to `combat` would mix neutral instant resolution with multi-turn play. | Extending `resolveCombat` into a multi-round engine would give it two reasons to change and make the neutral path harder to test. |
| New `application/battle` use-case folder                   | The match needs to lock heroes, queue battles, and map survivors back to world state, which is more than the battle rules themselves.                                 | Putting this in `application/match/attack.ts` would grow one file with orchestration, queue, and battle rules.                    |
