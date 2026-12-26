# Quickstart: Validating Hero Equipment

## Automated

```powershell
npm run check
```

```powershell
npm run build
```

Tests must cover:

- equip, swap, unequip, full inventory, locked hero, foreign hero;
- each stat in battle, including the clamps and a wiped stack with a health bonus;
- formula fight with negative changes; movement applied only at renewal;
- equal start-zone artifacts, levels by zone, camp artifact with a full inventory;
- defeat drops worn and carried items; exchange of 6; no item is duplicated or lost;
- the opponent's view holds no equipment, and hidden tiles hold no artifact type.

## Manual, two phones

1. `npm run dev:lan`, join with two clients.
2. Pick up a start-zone artifact; its tile shows name, slot and level, no stat changes.
3. Open the hero screen, equip it, check the totals.
4. Fight a player battle; unit details show the changed values.
5. Wear boots, end the turn, check the movement maximum.
6. Meet the second hero and pass a carried artifact.
