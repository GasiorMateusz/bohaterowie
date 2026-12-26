# Protocol Changes

Contracts are in `packages/shared`. The Colyseus schema does not change: tiles and `ownPlayer` are
already sent as JSON.

## Commands

```ts
| { type: 'hero.equip'; heroId: HeroId; itemId: ItemId }
| { type: 'hero.unequip'; heroId: HeroId; slot: ArtifactSlot }
```

Errors use existing codes: `ILLEGAL_ACTION` (not active, in a battle, item not carried, empty slot)
and `INVENTORY_FULL`. Ownership is checked as for other hero commands.

`army.exchange` is unchanged; it moves only carried items.

## Views

| Where                          | Change                                                                 |
| ------------------------------ | ---------------------------------------------------------------------- |
| `Hero`                         | `equipment`                                                            |
| `OwnPlayerView`                | `artifacts: Record<ItemId, string>`, type ids of items its heroes hold |
| Visible item or camp on a tile | `artifactType?: string`                                                |
| `BattleStackView`              | `unitHealth`, `speed`, `initiative` with changes applied               |

Enemy hero views get nothing new.
