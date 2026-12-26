# Data Model: Game Settings in the Lobby

## MatchSettings (shared DTO)

| Field                             | Type                             | Limits | Default from                  |
| --------------------------------- | -------------------------------- | ------ | ----------------------------- |
| `turnLimit`                       | integer                          | 5..60  | `balance.turnLimit`           |
| `mapSize`                         | integer                          | 20..32 | `balance.map.size`            |
| `artifacts`                       | even integer                     | 0..12  | 4 (today's layout)            |
| `obstaclePercent`                 | integer                          | 25..35 | `balance.map.obstaclePercent` |
| `resourcePiles`                   | `'low' \| 'normal' \| 'high'`    |        | `normal`                      |
| `guardedObjects`                  | `'low' \| 'normal' \| 'high'`    |        | `normal`                      |
| `guardStrength`                   | `'weak' \| 'normal' \| 'strong'` |        | `normal`                      |
| `movementPerTurn`                 | integer                          | 4..20  | `balance.movementPerTurn`     |
| `visionRadius`                    | integer                          | 2..8   | `balance.visionRadius`        |
| `turnsPerWeek`                    | integer                          | 2..10  | `balance.turnsPerWeek`        |
| `startingResources.gold`, `.wood` | integer                          | 0..100 | `balance.startingResources`   |
| `dailyIncome.gold`, `.wood`       | integer                          | 0..20  | `balance.dailyIncome`         |

Limits live in `apps/server/src/config/match-settings.ts`. Server startup fails if a configured default is outside them.

## Effect on the match balance

- Direct values replace the matching `balance` fields; `mapSize` and `obstaclePercent` go into `balance.map`.
- `balance.map` gains `objectLevels: { resourcePiles, guardedObjects }` and `artifacts`.
  - Per zone and object kind: `low` = `min(count, 1)`, `high` = `count × 2`. Applies to Gold and Wood piles (`resourcePiles`), camps and neutral groups (`guardedObjects`).
  - Each neutral zone holds `artifacts / 2`; start zones hold none.
- `guardStrength` factor: weak 0.75, strong 1.5, `max(1, round(value × factor))`, applied to passage, camp and neutral group strength ranges, camp rewards and the neutral group reward. A zero stays zero.

## Lobby state

| Field              | Rule                                                       |
| ------------------ | ---------------------------------------------------------- |
| `settings`         | Kept in a server-wide in-memory store; starts as defaults. |
| `settingsRevision` | Per room, starts at 0, +1 on every accepted change.        |

Transitions, all only in phase `lobby`:

- Accepted change or reset: new settings, revision +1, both `lobbyReady = false`.
- Change that alters nothing: rejected with `ILLEGAL_ACTION`.
- Both ready: match starts with the current settings, which are then fixed.
- Generation fails: both `lobbyReady = false`, settings and revision unchanged, both told.
