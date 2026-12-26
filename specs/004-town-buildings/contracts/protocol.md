# Protocol Changes (`packages/shared`)

No Colyseus schema change: the player view is already sent as JSON.

## Command

```ts
| { type: 'town.build'; townId: TownId; buildingId: BuildingId }
```

`parseEnvelope` reads both ids with the existing `readId`. Checks and their order are in [data-model.md](../data-model.md#build-checks-in-this-order).

| Refusal                                                                    | Code                                |
| -------------------------------------------------------------------------- | ----------------------------------- |
| Not your town, unknown building, highest level, already built today, siege | `ILLEGAL_ACTION`                    |
| Already pressed Ready                                                      | `PLAYER_READY`                      |
| Not enough Gold or Wood                                                    | `INSUFFICIENT_RESOURCES`            |
| Match not active                                                           | `INVALID_PHASE` (existing handling) |

## Views

- `OwnPlayerView.town`: `OwnTown` (adds `buildings`, `builtToday`).
- `VisibleEnemyView.town`: `Town`. Gains `buildings`; MUST NOT contain `builtToday`. Present only while the town is in sight, as now.
- `buildings` and `weeklyGrowth` are sent with keys in balance order, so that serialized views depend only on visible facts.

The enemy's Townhall income is never sent; their resources are already hidden.
