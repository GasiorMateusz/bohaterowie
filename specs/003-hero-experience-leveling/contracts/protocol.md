# Protocol Changes (`packages/shared`)

No Colyseus schema change: `ownPlayer` and `battle` are already JSON strings.

## Command

```ts
| { type: 'hero.assignPoints'; heroId: HeroId; damage: number; defense: number }
```

Both are integers ≥ 0, their sum is ≥ 1 and at most `statPoints`. Refused with `ILLEGAL_ACTION` for a hero that is not yours, not active, or in a running or queued battle. Uses the same ownership answer for unknown and enemy ids. A refusal changes nothing.

## Views

- `Hero`: the five fields in [data-model.md](../data-model.md). Sent only in `ownPlayer`.
- `EnemyHeroView`: unchanged. It MUST NOT gain any of them.
- `BattleStackView`: add `damage` and `defense` (base plus hero bonus, without the Defend bonus).
- `BattleView`: add `heroLevels: { attacker?: number; defender?: number }`.

## Messages

- `battle.ended`: add `ownExperience?: number` and `enemyExperience?: number`; absent for a side without a hero.
- `combat.resolved`: add `ownExperience?: number` and `enemyExperience?: number`; `enemyExperience` follows the same visibility rule as `enemyLosses`.
