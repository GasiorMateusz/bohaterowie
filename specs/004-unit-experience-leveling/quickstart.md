# Quickstart: Validate Unit Experience

## Automated

```powershell
npm run check
```

```powershell
npm run build
```

Tests must cover:

| Scenario                                        | Expected                                                        |
| ----------------------------------------------- | --------------------------------------------------------------- |
| 120 experience, 8 militia and 4 archers survive | stacks gain 80 and 40                                           |
| Loss without retreat, survivors remain          | they gain 0                                                     |
| Retreat                                         | survivors share the retreat amount                              |
| Garrison defends                                | garrison units gain by the same rule                            |
| Half of a stack dies                            | per-unit experience unchanged before the award                  |
| Transfer and recruit into veterans              | totals conserved, average drops with recruits                   |
| Level 1, 2, 3 in battle                         | +1 def; +1 def +1 dmg; +1 def +2 dmg +1 speed                   |
| Level 2 stack of strength 10 vs a neutral group | counts as 12                                                    |
| Opponent's projection                           | no `experience`, `level` or `experienceToNext` outside a battle |

## In the game

1. Start the app with two players (see the root README).
2. Win a fight against a neutral group. The result shows the unit experience; your stacks show level 0 and less experience needed.
3. Fight again until a stack reaches level 1.
4. Buy recruits of that type and add them to the hero. The level follows the new average.
5. Attack the other player. The battle details of a level 3 stack show the raised defense, damage and speed to both players.
