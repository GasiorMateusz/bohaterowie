# Data Model: Town Buildings

## Shared types

```ts
/** 'townhall', or a unit type id for that unit's building. */
export type BuildingId = string

export interface Town {
  // existing fields
  buildings: Partial<Record<BuildingId, number>> // level; 0 = not bought
  weeklyGrowth: Partial<Record<UnitTypeId, number>> // 0 until the unit building is bought
}

export interface OwnTown extends Town {
  builtToday: boolean
}
```

`GameState.towns` and `OwnPlayerView.town` use `OwnTown`; `VisibleEnemyView.town` stays `Town`.

## Balance configuration

```ts
interface BuildingsBalance {
  townhall: { cost: ResourceAmounts; dailyGold: number }[] // 3 levels
  units: Record<UnitTypeId, { cost: ResourceAmounts; weeklyGrowth: number }[]> // 2 levels
}
```

`BalanceConfig.buildings` has this type.

Values are in the [spec](spec.md#balance-values). `dailyGold` is the total for that level (1, 2, 3), not an addition to the level below.

Removed: `units.*.weeklyGrowth`, `recruitPoolWeeks.starting`.

### Validation at start-up

- `townhall` has 3 levels; `buildings.units` names exactly the unit types, each with 2 levels.
- No unit type is called `townhall`.
- Costs are integers ≥ 0. Each level costs more Gold than the one below and no less Wood (FR-005).
- `dailyGold` and `weeklyGrowth` are integers ≥ 1 and rise with the level.

## Rules

| Event                   | Change                                                                     |
| ----------------------- | -------------------------------------------------------------------------- |
| Match starts            | All levels 0, `weeklyGrowth` and `availableRecruits` 0, `builtToday` false |
| Build                   | Pay the next level's cost, level +1, `builtToday` true                     |
| … unit building level 1 | `weeklyGrowth` = level value; pool + `ceil(growth / 2)`                    |
| … unit building level 2 | `weeklyGrowth` = level value; pool unchanged                               |
| New turn                | `builtToday` false; owner's income = base + Townhall `dailyGold`           |
| New week                | Unchanged `growRecruits`: pool + growth, at most two weeks of growth       |

### Build checks, in this order

1. Own town (unknown and enemy ids get the same answer).
2. Player has not pressed Ready.
3. Town is not under siege.
4. Building exists.
5. Not at its highest level.
6. Not already built today.
7. Enough Gold and Wood.

A rejection changes nothing.
