# Data Model: Hero Equipment and Artifacts

## Types

```ts
type ArtifactSlot =
  'helmet' | 'chestplate' | 'trousers' | 'boots' | 'leftArm' | 'rightArm'
type ArtifactStat =
  'damage' | 'defense' | 'health' | 'speed' | 'initiative' | 'movement'

interface ArtifactType {
  name: string
  slot: ArtifactSlot
  level: 1 | 2 | 3
  modifiers: Partial<Record<ArtifactStat, number>>
}
```

## Changes

| Entity        | Change                                                                  |
| ------------- | ----------------------------------------------------------------------- |
| `Hero`        | add `equipment: Partial<Record<ArtifactSlot, ItemId>>`, `{}` by default |
| Camp object   | add `artifactId?: ItemId`; then `reward` is empty                       |
| `Item`        | unchanged `{ id, typeId }`; `typeId` is a catalogue key                 |
| `BattleStack` | add health, speed and initiative changes                                |
| Balance       | add `artifacts`, `map.artifacts`; `inventoryLimit` 3 → 6                |

## Rules

- A worn id is not also in `inventory`. Every held or placed id is in exactly one place.
- Equip: the item is in the inventory; its slot comes from the type; a worn item swaps into the
  inventory.
- Unequip: the slot is filled; `INVENTORY_FULL` when the inventory holds 6.
- Both: own active hero, not in a battle. Allowed after `turn.ready`.
- Defeat drops worn and carried items by the existing drop rule.
- Validation at startup: known slot, level and stats; non-zero integers; enough level-1 types for
  `perStartZone` and level-2 types for `perNeutralZone`; a level-3 type when `campPercent > 0`.

## Catalogue (approved by the project owner, 2026-12-26)

| Slot       | Level 1                   | Level 2                                  | Level 3                                           |
| ---------- | ------------------------- | ---------------------------------------- | ------------------------------------------------- |
| Helmet     | Leather Cap: defense +1   | Horned Helm: damage +2, defense -1       | Crown of Command: damage +2, defense +2, init. +1 |
| Chestplate | Padded Vest: health +2    | Iron Cuirass: defense +2, speed -1       | Dragon Cuirass: defense +3, health +5             |
| Trousers   | Scout Breeches: init. +1  | Chain Leggings: health +4, initiative -1 | Giant's Greaves: health +8, damage +1             |
| Boots      | Worn Boots: movement +1   | Striders: movement +2, defense -1        | Winged Boots: movement +3, speed +1               |
| Left arm   | Wooden Shield: defense +1 | Tower Shield: defense +3, damage -1      | Aegis: defense +3, health +3                      |
| Right arm  | Short Sword: damage +1    | Battle Axe: damage +3, defense -1        | Sunblade: damage +3, speed +1                     |
