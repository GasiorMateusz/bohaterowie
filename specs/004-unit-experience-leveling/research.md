# Research: Unit Experience and Levels

No unknowns needed outside research. The decisions below come from reading the current code.

## 1. Where the experience is stored

- **Decision**: An optional integer `experience` on `UnitStack`, the total of the stack. Absent means 0, and 0 is never stored. The level is derived: the highest level with `experience >= threshold * count`.
- **Rationale**: An army already has at most one stack per unit type, so an average is all that is needed. Integer comparison avoids rounding at a threshold. Stacks without experience (guards, rewards, loss lists, fixtures) do not change.
- **Alternatives**: Per-unit records (nothing needs single units). A stored level (can disagree with the experience). A required field (changes many call sites for no behaviour).

## 2. One rule for losses and for the award

- **Decision**: One function takes the army before the fight, the surviving counts and the hero-rule amount. Each surviving stack gets `floor(before * left / count) + floor(amount * left / totalLeft)`.
- **Rationale**: It covers FR-002 and FR-006 in one place. Both kinds of fight use it.
- **Alternatives**: Scaling inside `resolveCombat` and again in battle settlement (duplicated rule).

## 3. Formula fights

- **Decision**: `fight()` applies the function, so its callers receive finished armies. Sides without a player (neutrals, guards) are skipped. `resolveCombat` takes a percentage per stack (`100 + 10 * level`) and multiplies it with the side scale that already exists.
- **Rationale**: `attack.ts` needs no change. All weights stay integers, so the loss formula stays exact. `armyStrength` is unchanged, so map generation, the guard bonus and the score are unaffected.

## 4. Tactical battles

- **Decision**: `startBattle` adds the level boosts to the stack's `damageBonus` and `defenseBonus`, and two new stack fields hold `level` and `speedBonus`. Every place that reads `profile.speed` adds `speedBonus`.
- **Rationale**: The hero bonus already travels this way. A level cannot change during a battle.
- **Alternatives**: A profile per stack (changes every profile lookup).

## 5. Transfers and merges

- **Decision**: Moved units take `floor(experience * moved / count)` from their old stack, computed from the armies before the exchange. The source keeps the rest. Merging adds the totals (FR-007).
- **Rationale**: A transfer never creates or loses experience.
- **Known limit**: With a total that does not divide evenly, the per-unit average can shift by less than 1 point.

## 6. Experience above level 3

- **Decision**: No cap on stored experience.
- **Rationale**: The spec asks for averaging and does not ask for a cap. A surplus can keep a stack at level 3 after recruits join, which is unlikely within 15 turns.

## 7. What the opponent sees

- **Decision**: `orderStacks` returns only `unitTypeId` and `count`.
- **Rationale**: Every opponent-facing army already passes through it (`project-player.ts`). Without this change, enemy heroes and garrisons would leak experience.

## 8. What the owner sees

- **Decision**: The owner's projection adds `level` and `experienceToNext` to each own stack. Fight messages add `ownUnitExperience`.
- **Rationale**: The client holds no thresholds or rules.

## 9. Balance values

- **Decision**: A `unitExperience` block in the server balance with cumulative boosts per level, validated at start. Recorded as section 1.6 of `docs/08_execution_plan.md`.
- **Open for the owner**: The thresholds 15, 45 and 105 are proposals from the spec. They can be tuned without code changes.
