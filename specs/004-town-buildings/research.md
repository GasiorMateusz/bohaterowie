# Research: Town Buildings

No technical unknowns needed outside research. The decisions below come from reading the current code.

## 1. Where the rules live

- **Decision**: In `modules/settlement` (new `build.ts`), called from `application/match/town-commands.ts`.
- **Rationale**: Settlement already owns the garrison, recruit pool and growth, and already depends on `economy`.
- **Alternative**: A new `buildings` module. It has no responsibility apart from the town.

## 2. State shape

- **Decision**: `Town.buildings` holds levels. `builtToday` is on a new `OwnTown extends Town`, used by the server state and `ownPlayer.town`.
- **Rationale**: Levels are visible with an enemy town in sight (FR-017); whether it built today is history, which `projectTown` already withholds. A separate type removes the field instead of faking `false`.
- **Alternative**: `builtToday` on `Town`, reset to `false` in the enemy view. That sends a value that is not true.

## 3. Weekly growth

- **Decision**: Keep `Town.weeklyGrowth`. It starts at 0 for every unit and is set when a unit building is bought or upgraded.
- **Rationale**: `growRecruits` and the client keep working: with growth 0 the pool stays 0. FR-014's two-week cap follows the current growth.
- **Alternative**: Derive growth from levels on every use. More changes, and the client already reads the field.

## 4. Balance shape

- **Decision**: One `buildings` block in `balance.ts` with a list of levels for the Townhall and for each unit. `units.*.weeklyGrowth` and `recruitPoolWeeks.starting` are removed.
- **Rationale**: One place per value (FR-018). The number of levels is the length of the list.
- **Alternative**: Keep `weeklyGrowth` on units and add level 2 elsewhere. The same value would live in two places.

## 5. Command

- **Decision**: `{ type: 'town.build', townId, buildingId }`, without a target level.
- **Rationale**: The request id already makes a resend harmless, and a town accepts one purchase per day, so a double tap cannot buy two levels.
- **Alternative**: Send the target level. It guards a case that cannot happen.

## 6. Errors

- **Decision**: Reuse `ILLEGAL_ACTION` (unknown building, highest level, already built today, siege, not your town), `INSUFFICIENT_RESOURCES`, `PLAYER_READY` and `INVALID_PHASE`, each with its own message.
- **Rationale**: The client shows the message; no new code needs different handling.

## 7. Confirmation

- **Decision**: Inline in the building's card: **Build** is replaced by **Cancel** and **Confirm**, with Cancel where Build was. The pending building is local UI state.
- **Rationale**: A double tap on Build cancels instead of buying, without a timer.
- **Alternatives**: `window.confirm` (not used anywhere in the client); the timed second press used by Ready (a double tap needs extra timing rules).

## 8. Taps (SC-001)

- **Decision**: The town keeps opening on Garrison. Path: select town, Open town, Recruitment, Build, Confirm (5).
- **Rationale**: Owner's choice during planning.
