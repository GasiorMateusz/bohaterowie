# Protocol Changes (`packages/shared`)

No Colyseus schema change and no new command: `ownPlayer` and `battle` are already JSON strings. All changes add fields.

## Views

- `UnitStack`: add `experience?`, `level?`, `experienceToNext?` (see [data-model.md](../data-model.md)).
- `ownPlayer` heroes and town garrison: every stack carries `level` and `experienceToNext`.
- `visibleEnemies` heroes and garrison, and all loss lists: only `unitTypeId` and `count`.
- `BattleStackView`: add `level` and `speed` (base plus boost). `damage` and `defense` include the level boost. Both participants receive them.

## Messages

- `battle.ended` and `combat.resolved`: add `ownUnitExperience?: number`, the sum given to the recipient's surviving units. Absent when the recipient has no surviving units. There is no enemy counterpart.
