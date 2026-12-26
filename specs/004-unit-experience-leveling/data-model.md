# Data Model: Unit Experience and Levels

## UnitStack (`packages/shared`)

| Field                 | Type            | Rule                                                      |
| --------------------- | --------------- | --------------------------------------------------------- |
| `unitTypeId`, `count` | unchanged       |                                                           |
| `experience?`         | integer > 0     | Total of the stack. Absent means 0.                       |
| `level?`              | 0 to 3          | Owner's view only, never stored.                          |
| `experienceToNext?`   | integer or null | Owner's view only. Per unit, rounded up; null at level 3. |

## Balance (`unitExperience`)

```ts
{
  levels: [
    { experience: 15, damage: 0, defense: 1, speed: 0 },
    { experience: 45, damage: 1, defense: 1, speed: 0 },
    { experience: 105, damage: 2, defense: 1, speed: 1 },
  ],
  formulaStrengthPercent: 10, // per level
}
```

Boosts are totals for that level, not increments. Validation: non-negative integers, thresholds strictly rising with a growing step, boosts never falling.

## BattleStack (server)

Adds `level: number` and `speedBonus: number`, both fixed at battle start. `damageBonus` and `defenseBonus` become hero bonus plus level boost.

## State changes

| Event                               | Experience of a stack                                                 |
| ----------------------------------- | --------------------------------------------------------------------- |
| Recruit, camp reward, starting army | new units bring 0                                                     |
| Merge                               | totals add up                                                         |
| Transfer of `moved` units           | `floor(experience * moved / count)` goes with them                    |
| Fight, `left` survivors             | `floor(experience * left / count) + floor(amount * left / totalLeft)` |
| Stack wiped out, hero defeated      | gone                                                                  |

`amount` is `experienceFor(hitPointsLost, percent)` of that side, the same value the hero gets. A garrison uses the defender's percent.
