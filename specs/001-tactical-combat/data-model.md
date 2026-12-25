# Data Model: Tactical Hex Combat Between Players

Entities come from the spec's Key Entities. Domain types live in `apps/server/src/modules/battle`. Only the view types live in `packages/shared`.

## Battlefield

- `size`: integer, default 8 (from `battle.battlefieldSize`).
- `cells`: the set of all hexes in axial coordinates `{ q, r }` within the size. Each cell is `passable` or `impassable`.
- `impassable`: about 15% of cells (`battle.obstaclePercent`).
- `startZones`: hexes on the left (attacker) and right (defender) columns that are passable.

**Validation**

- Every stack starts on a passable start hex of its side.
- A passable path exists from the attacker zone to the defender zone (checked at generation).
- No two stacks share a hex (FR-007).

## Battle

| Field         | Type                                                                                   | Notes                                |
| ------------- | -------------------------------------------------------------------------------------- | ------------------------------------ |
| `id`          | string                                                                                 | Battle identifier.                   |
| `attacker`    | `{ playerId, heroId }`                                                                 | The side that moved.                 |
| `defender`    | `{ playerId, heroId }` or `{ playerId, townId }`                                       | A hero or a town garrison.           |
| `battlefield` | Battlefield                                                                            | Fixed for the battle.                |
| `stacks`      | BattleStack[]                                                                          | All stacks of both sides.            |
| `round`       | integer ≥ 1                                                                            | Starts at 1.                         |
| `level`       | integer 0–5                                                                            | Current initiative level.            |
| `status`      | `'active' \| 'won' \| 'draw'`                                                          | `won` also records the winning side. |
| `result`      | `{ winner: 'attacker' \| 'defender' \| null, reason: 'annihilation' \| 'roundLimit' }` | Set when status leaves `active`.     |

**State transitions**

- `active` → `won` when one side has no living stacks.
- `active` → `draw` when round `battle.roundLimit` (30) closes with both sides alive.
- A waiting battle is not in this aggregate. It is an entry in the application queue (see below).

## BattleStack

| Field         | Type                       | Notes                                                           |
| ------------- | -------------------------- | --------------------------------------------------------------- |
| `id`          | string                     | Unique per battle.                                              |
| `side`        | `'attacker' \| 'defender'` | Owner side.                                                     |
| `unitTypeId`  | UnitTypeId                 | Key into `balance.units`.                                       |
| `count`       | integer ≥ 0                | Living units. Zero means the stack is removed.                  |
| `health`      | integer ≥ 0                | Total remaining health across the stack (FR-010).               |
| `position`    | `{ q, r }`                 | Current hex.                                                    |
| `hasActed`    | boolean                    | Reset when the round starts.                                    |
| `isDefending` | boolean                    | Set by Defend; cleared on the stack's next activation (FR-020). |

**Derived values**

- `initiative`, `speed`, `attackType`, `range`, `damageStrength`, `defense`, and `maxHealth` come from the unit type's `battle` config.
- `defense` used in damage = configured defense + (`battle.defendBonus` if `isDefending`).

**Validation**

- `count` drops as units die: `count = ceil(health / unitHealth)` with `health` capped to `count × unitHealth`.
- A stack with `count` 0 is removed from `stacks`.

## Initiative schedule (derived, not stored)

For a battle state, the scheduler derives:

- `level`: the current level.
- `actable`: living stacks with initiative equal to `level` and `hasActed === false`.
- Level closes when `actable` is empty. Then the next level with living, unacted stacks becomes current. If level 0 closes and both sides have stacks, a new round begins at level 5 and all `hasActed` flags reset.

## BattleAction (command input)

Discriminated union, one of:

- `move`: `{ stackId, path: Coord[] }`. The path starts with the first step (same convention as `hero.move`).
- `attack` (melee): `{ stackId, targetStackId, path }`. The path ends next to the target. If the target is already adjacent, the path is empty.
- `shoot` (ranged): `{ stackId, targetStackId }`. No movement.
- `wait`: `{ stackId }`.
- `defend`: `{ stackId }`.

**Validation rules**

- The stack belongs to the player's side and is actable at the current level (FR-013, FR-014, spec US1 scenario 7).
- The stack has not acted this round.
- Move and attack paths: each step is adjacent, passable, unoccupied at the time of the step, and the total length ≤ speed (FR-016).
- A melee attack needs the path to end adjacent to the target (FR-017). If several enemies are adjacent to the end hex, the target must be one of them.
- A ranged shot needs the target within `range` hex distance (FR-018). A ranged stack that moves cannot shoot in the same activation (FR-015).
- A rejected action changes nothing (FR-021).

## Application queue (`application/battle`)

- `queue`: battles waiting for the running battle to end, in attack order.
- `lockedHeroIds`: heroes in a running or waiting battle. They take no world-map commands.
- A waiting battle is cancelled and its hero unlocked if its target was defeated or is no longer adjacent.

## Settlement result

When a battle ends, the application maps the survivors back:

- Attacker survivors (units with count > 0) return to the attacking hero. If none survive, the hero is removed with `loseHero`.
- Defender hero survivors return to the defending hero; with none, `loseHero` applies.
- Defender town survivors return to the garrison. Capture requires beating all garrison stacks and having at least one unit left (D10).
- Winning attacker enters the tile (`enterTile`). A draw leaves the attacker on its tile (spec edge case).
- Wounded survivors are fully healed after the battle (spec assumption).

## Player battle view (view type, in `packages/shared`)

Shape and rules are in [contracts/battle-protocol.md](contracts/battle-protocol.md).

- `battleId`, `round`, `level`, `status`, `viewerSide`.
- `battlefield`: size and impassable hexes.
- `stacks`: all stacks with position, count, `hasActed`, `isDefending`, and unit type.
- `canAct`: stack ids the viewer may command now.
- `pendingOpponentStackIds`: opponent stack ids that have not acted this round (FR-023).
- `legal`: for each actable stack, its reachable hexes and legal target stack ids. Computed on the server, so the client never decides legality.

## Decisions that fill gaps in the design documents

These apply to every task in `tasks.md`.

1. **Battlefield shape.** Axial cells in a rectangle of `size` columns and `size` rows, flat-top, odd columns shifted half a hex down (see `isInBounds` in `modules/battle/hex-geometry.ts`). On the wire `x` is `q` and `y` is `r`, so coordinates are never negative. The attacker zone is column `q = 0`; the defender zone is column `q = size - 1`.
2. **Step-by-step battle movement (FR-014a).** Needs state that the tables above do not list: `BattleStack.route` (`{ path, stepsLeft, targetStackId? } | null`), `Battle.routeOrder` (stack ids in command-acceptance order) and `Battle.rngState`. A level cannot close while a route is running.
3. **Strike back once per round (FR-011a).** Needs `BattleStack.hasStruckBack`, reset with `hasActed`.
