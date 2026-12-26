# Research: Game Settings in the Lobby

## Map generation at extreme settings (measured 2026-12-26)

A throwaway sweep ran 200 single-seed generations per combination of map size (20, 26, 32), obstacle share (25, 30, 35) and object settings (default, all high with 12 artifacts, all low with none). Zone contents were changed in memory; guard strength was not varied.

| Case                   | One seed succeeds | With up to 100 seeds |
| ---------------------- | ----------------- | -------------------- |
| Default and all-high   | 33 to 54%         | effectively always   |
| All-low, no artifacts  | 10 to 14%         | almost always, slow  |
| Size 26, obstacles 35% | 0%                | never                |

The most common failure everywhere is the existing start-zone size rule. All-high is not a risk.

## R1. Obstacle count rounding

- **Decision**: clamp the blocked-tile count to `ceil(area × 25%)..floor(area × 35%)` in `generate-world.ts`.
- **Rationale**: `round(area × share)` can land outside the allowed share, and then every seed fails. This happens at 35% on sizes such as 26, and at 25% on every odd size. The default (400 tiles, 30%) is unchanged.
- **Alternatives**: narrow the setting to 26 to 34% (hides the fault, contradicts FR-003).

## R2. Low object level and "neutral zones are richer"

- **Problem**: on low, a neutral zone holds the same object counts as a start zone, so the existing richness rule passes only by luck of the drawn amounts. At 32 × 32 (about 100 ms per seed) this would often miss the 2 second target (SC-005).
- **Decision**: draw a neutral zone's contents again (bounded, for example 20 times) until it is worth more than a start zone, before any carving. If none is, the seed fails as today.
- **Rationale**: costs microseconds, keeps the rule and the counts. With default counts the first draw always passes, so the same seed gives the same map as today.
- **Alternatives**: drop the rule on low (weakens feature 002); give neutral zones extra objects on low (contradicts FR-015).

## R3. How settings reach the rules

- **Decision**: `applyMatchSettings(balance, settings)` returns a complete `BalanceConfig` for one match. The session builds a `MatchEngine` from it when the match starts.
- **Rationale**: the rules already read everything from `balance`, so they stay unchanged. Guard strength is applied here too, by scaling the guard ranges and rewards.
- **Alternatives**: store settings in the game state and read them in each rule (touches many files).

## R4. Ready against unseen settings

- **Decision**: the public state carries `settingsRevision`; `lobby.ready` sends the revision the player saw. A `ready: true` with another revision is rejected with `STALE_STATE`.
- **Rationale**: clearing readiness alone does not cover a Ready that is already on its way (SC-003).

## R5. Failed generation

- **Decision**: the world module throws a named `MapGenerationError`. The session catches only that, clears both players' readiness and sends both a `match.startFailed` message.
- **Rationale**: today the second player gets `INTERNAL_ERROR` and the first gets nothing (FR-013). Other errors keep today's handling.

## R6. Settings across matches

- **Decision**: the game server holds one in-memory settings store and passes it to each room's `GameSession`.
- **Rationale**: every match has a new room; FR-014 needs the values to outlive it. No persistence.

## R7. What the client knows

- **Decision**: current values travel in the public state. Limits and defaults come from the server configuration at build time, like the existing `__BALANCE__`.
- **Rationale**: existing pattern, and the server still validates every change. In-game screens override `turnLimit`, `turnsPerWeek`, `movementPerTurn` and `dailyIncome` in the display balance with the match settings (FR-011).
