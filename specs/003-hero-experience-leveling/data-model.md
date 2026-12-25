# Data Model

## Hero (shared, extended)

| Field          | Start | Rule                                           |
| -------------- | ----- | ---------------------------------------------- |
| `experience`   | 0     | Integer; only grows. Keeps growing at 200.     |
| `level`        | 1     | Highest `n` with threshold ≤ experience; ≤ 200 |
| `statPoints`   | 0     | Unassigned; +2 per level gained                |
| `damageBonus`  | 0     | Permanent; raised only by assignment           |
| `defenseBonus` | 0     | Permanent; raised only by assignment           |

`statPoints + damageBonus + defenseBonus = 2 × (level − 1)`.

Defeat and retreat both keep all five. Defeat takes the army, items, position and movement.

## Balance: `heroes` block (validated at start)

| Field                    | Value |
| ------------------------ | ----- |
| `levelStep`              | 50    |
| `maxLevel`               | 200   |
| `pointsPerLevel`         | 2     |
| `winPercent`             | 120   |
| `drawPercent`            | 100   |
| `retreatPercent`         | 80    |
| `formulaBonusPercent`    | 2     |
| `retreatMovement`        | 4     |
| `retreatRerolls`         | 3     | Extra draws when a random retreat direction allows no step |
| `guardHealthPerStrength` | 10    |

All are non-negative integers; `levelStep` and `maxLevel` are at least 1.

## GameState

`trails: Record<HeroId, Coord[]>`: server only (research section 6).

## BattleStack

`damageBonus`, `defenseBonus`: set at creation, 0 for a garrison.

## Battle

`heroLevels: Partial<Record<BattleSide, number>>`: set at creation; no entry for a garrison.
