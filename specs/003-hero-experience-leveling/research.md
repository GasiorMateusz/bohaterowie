# Research: Hero Experience and Levels

All findings come from the current code. No new dependency is needed.

## 1. Where progression lives

- **Decision**: `Hero` gets `experience`, `level`, `statPoints`, `damageBonus`, `defenseBonus`. The rules are pure functions in `modules/heroes/experience.ts`.
- **Rationale**: `defeatHero` rebuilds a hero with `createHero` and carries these five over, because the owner decided that progress is never lost. The client receives `Hero` only in `ownPlayer`; enemy heroes use `EnemyHeroView`, which lists its fields explicitly.
- **Alternative**: a separate progression module. Rejected: these are hero rules.

## 2. Integer arithmetic

- **Decision**: multipliers are percentages (120, 100, 80). Experience is `floor(hitPoints × percent / 100)`, once per fight. Level `n` needs `50 × n × (n − 1) / 2`.
- **Decision (formula bonus)**: each side's strength is `armyStrength × (100 + 2 × assignedPoints)`, and `100` for a side without a hero. Both sides are scaled by 100, so no rounding happens and the loss ratio stays exact.

## 3. Hit points lost

- **Tactical battle**: for both sides, `count × unit health` of the armies before the battle minus the remaining `health` of the battle stacks. This includes partial damage and excludes overkill and the retreating side's survivors. The armies are locked during a battle, so they are still in the state at settlement.
- **Formula fight**: lost units × unit health, for both sides.
- A defeated neutral group or camp guard also adds 10 per point of its army strength at the start of that fight. Its units are counted too; the owner confirmed this, which roughly doubles the experience for defeated guards.

## 4. Who earns it

Winner 120 %, draw (including the round limit) 100 %, retreating loser 80 %, other loser 0. A town garrison has no hero and earns nothing. A two-stage attack awards each fight separately.

## 5. Bonuses in tactical battles

- **Decision**: `BattleStack` gets `damageBonus` and `defenseBonus`, copied from the hero at battle start and added in `damage.ts`.
- **Rationale**: profiles are per unit type and shared by both sides, so the bonus cannot live there.
- **Client**: the unit details sheet reads base values from a build-time copy of the balance. `BattleStackView` therefore carries `damage` and `defense`, which replace those two rows.

## 6. Retreat

- **Trail**: `GameState.trails[heroId]` holds the tiles the hero has left this turn, oldest first. It is cleared at turn change and when the hero leaves the board. It stays on the server.
- **Attacker**: walks the trail backwards while the summed entry cost is at most 4.
- **Defender, or an attacker with an empty trail**: one random direction of 8, drawn again up to 3 times while its first tile is not free, up to 4 steps, using the match random sequence. A defender did not move to the battle, even if it moved earlier in the turn.
- **Stops**: map edge, impassable tile, a hero, or any map object. A hero with no legal step stays where it is.
- **Cost**: the retreat does not spend the hero's remaining movement.
- **Order**: move the retreating hero first. A winning attacker enters the defender's tile only if it is now free.

## 7. Assigning points

- **Decision**: command `hero.assignPoints`. Refused while the hero is in a running or queued battle. Allowed after `turn.ready`, because FR-011a says any time outside a battle.
- **Consequence**: the comment in `ownership.ts` ("every command except `turn.ready` needs an open turn") must be updated.
