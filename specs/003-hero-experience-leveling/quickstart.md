# Quickstart: validate hero experience

```powershell
npm run check
```

```powershell
npm run build
```

```powershell
npm run dev
```

Join with two browser tabs, then check:

1. **Neutral win**: attack a neutral group and win. The result shows experience; the hero panel shows the new total and level.
2. **Points**: after level 2 (50 experience), assign 2 points. They cannot be taken back.
3. **Battle**: fight the other player. Unit details show boosted damage and defense and both hero levels.
4. **Retreat**: move toward the enemy, attack, retreat. The hero walks back up to 4 movement points, keeps its surviving units and gains 80 % of the hit points lost. The winner gains 120 %.
5. **Fog of War**: outside the battle, the enemy hero shows no level or bonuses.

Rules that are hard to reach by hand (level cap, several thresholds at once, blocked retreat, round-limit draw) are covered by domain tests.
