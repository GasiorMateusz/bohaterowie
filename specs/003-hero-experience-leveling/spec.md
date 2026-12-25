# Feature Specification: Hero Experience and Levels

**Feature Branch**: `003-hero-experience-leveling`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "heroes got their own statistics that influence the units in the army. Heroes get experience from fights. Experience is based on the amount of heath points lost in total during the battle. When winning hero gets 1.2 * hp amount of exp and when loosing then getting 0.8 only if retreating, not when loosing the battle. heroes can level up to 200lvl each lvl requires more exp to level up"

## Clarifications

### Session 2026-12-25

- Q: How should a hero earn experience from fights against neutral groups, camp guards and town garrisons? → A: All fights count, using the health of units actually lost; a defeated neutral group or camp guard also counts as 10 hit points per point of its strength, on top of its units (confirmed by the project owner, knowing this roughly doubles the experience for defeated guards).
- Q: Which unit values can a player raise with the hero's level points? → A: Damage and defense only; 1 point = +1.
- Q: What can a player learn about the opponent's hero level and point bonuses? → A: During a battle only, both players see each other's hero level and boosted unit damage and defense.
- Q: When does a player assign the 2 points from a level-up? → A: Any time outside a battle; unassigned points are saved and have no effect; assigned points are permanent.
- Q: Should the hero's damage and defense points also help in fights settled by the formula? → A: Yes, each assigned point adds 2% to the army's strength in formula fights.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Hero earns experience from a won battle (Priority: P1)

After a hero wins a battle, the hero gains experience. The amount depends on how many hit points were lost in total during that battle: the hero receives 1.2 experience for every hit point lost.

**Why this priority**: Experience is the core of the feature. Every other part (levels, statistics) depends on heroes earning it.

**Independent Test**: Fight a battle that the hero wins with a known total of lost hit points, then check the hero's experience equals 1.2 times that total.

**Acceptance Scenarios**:

1. **Given** a hero wins a battle in which 50 hit points were lost in total, **When** the battle ends, **Then** the hero gains 60 experience.
2. **Given** a hero wins a battle in which no hit points were lost, **When** the battle ends, **Then** the hero gains 0 experience.
3. **Given** a hero wins a battle and already has experience, **When** the battle ends, **Then** the new experience is added to the existing total and is never reduced.

---

### User Story 2 - Hero gains reduced experience only when retreating from a battle (Priority: P2)

When a hero loses a battle, it gains no experience unless it retreated. A hero that retreats gains 0.8 experience for every hit point lost in total during the battle.

**Why this priority**: This rule defines the penalty for losing and gives the player a reason to retreat, but it depends on the win rule from User Story 1 and on a retreat action.

**Independent Test**: Run one battle that the hero loses without retreating and one that the hero loses after retreating; check that the first gives 0 experience and the second gives 0.8 times the lost hit points.

**Acceptance Scenarios**:

1. **Given** a hero loses a battle without retreating, **When** the battle ends, **Then** the hero gains 0 experience, even if many hit points were lost.
2. **Given** a hero retreats from a battle in which 50 hit points were lost in total, **When** the retreat completes, **Then** the hero gains 40 experience.
3. **Given** a hero retreats from a battle in which no hit points were lost, **When** the retreat completes, **Then** the hero gains 0 experience.

---

### User Story 3 - Hero levels up to level 200 (Priority: P3)

A hero's level rises when its experience reaches the amount required for the next level. Each level requires more experience than the one before it. A hero cannot go above level 200.

**Why this priority**: Levels make experience visible and lasting, but the experience rules must work first.

**Independent Test**: Give a hero enough experience to pass one level threshold, then check the level and the remaining experience; then give it experience beyond level 200 and check that the level stops at 200.

**Acceptance Scenarios**:

1. **Given** a hero at level 1 with experience just below the threshold for level 2, **When** it gains experience that crosses the threshold, **Then** it becomes level 2.
2. **Given** a hero gains enough experience to cross several thresholds at once, **When** the gain is applied, **Then** the hero reaches the correct final level.
3. **Given** the experience needed for each level, **When** the hero reaches a higher level, **Then** the experience needed for the next level is larger than for the previous one.
4. **Given** a hero at level 200, **When** it gains more experience, **Then** its level stays at 200 and the hero does not gain further levels.

---

### User Story 4 - Hero statistics affect the army (Priority: P4)

Each hero has its own damage and defense statistics. They change the strength of the units in the hero's army, and the player raises them with the points gained on each level.

**Why this priority**: Statistics make levels matter in battle, but they depend on experience and levels working first.

**Independent Test**: Compare two heroes with identical armies but different statistics and check that the battle result or unit strength differs in the expected direction.

**Acceptance Scenarios**:

1. **Given** two heroes with identical armies and different statistics, **When** each hero's army is used in a battle, **Then** the army of the stronger hero performs measurably better.
2. **Given** a hero levels up, **When** the player assigns the new points, **Then** the army's strength reflects them.
3. **Given** a hero with 10 assigned points, **When** its army fights a neutral group, **Then** the army's strength is 20% higher.

---

### Edge Cases

- A hero's hit points are lost to several opponents or several stacks in the same battle: all lost hit points count toward the total.
- A battle ends in a draw: each hero gains 1.0 experience per hit point lost in that battle, rounded down.
- A hero retreats when the battle has no hit points lost yet: the hero gains 0 experience.
- A hero loses a battle and is defeated: no experience is gained from that fight without retreat, and the experience gained before stays.
- A hero retreats with a path shorter than 4 movement points: it moves back as far as the path goes.
- A hero reaches level 200 from a single gain that would overshoot: the excess experience does not raise the level above 200.
- The experience for a battle is a fraction: it is rounded down to a whole number of experience points.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST award experience to a hero that wins a battle equal to 1.2 times the total hit points lost by all units in that battle. In a draw, each hero MUST instead receive 1.0 times that total.
- **FR-001a**: In a fight settled without a tactical battle (neutral group, camp guard, town garrison), the total hit points lost MUST be the unit health of every unit actually lost on either side, plus, when a neutral group or camp guard is defeated, 10 hit points per point of its strength.
- **FR-002**: System MUST award experience to a hero that loses a battle only when the hero retreated from that battle; the award is 0.8 times the total hit points lost in that battle.
- **FR-002a**: When a hero retreats, the battle ends and the hero MUST move backward along the path it took to the battle, by up to 4 movement points, before the fight started. If the hero did not move to the battle, it MUST move up to 4 steps in a random direction instead, chosen among the directions whose first tile it can enter. The move stops at an impassable tile or at the map edge.
- **FR-002b**: A hero is defeated only when it has no units left. A retreating hero that still has units MUST stay on the board and keep its surviving units and its experience.
- **FR-003**: System MUST award no experience to a hero that loses a battle without retreating, regardless of hit points lost.
- **FR-004**: System MUST round the experience awarded for a battle down to a whole number.
- **FR-005**: System MUST add awarded experience to the hero's existing experience total and never reduce that total.
- **FR-006**: System MUST raise a hero's level once its experience reaches the threshold for the next level, and it MUST apply every threshold crossed by a single gain.
- **FR-007**: System MUST require more experience for each successive level than for the level before it. The total experience needed to reach level n is 50 × n × (n − 1) / 2 (level 2 at 50, level 10 at 2,250, level 200 at 995,000).
- **FR-008**: System MUST cap a hero's level at 200, and experience gained at level 200 MUST NOT change the level.
- **FR-009**: System MUST give each hero its own statistics, which are stored with the hero and used when its army fights.
- **FR-010**: System MUST change the strength of the army according to the statistics of the hero who commands it. Hero statistics are damage and defense only. Each level adds 2 points, and the player chooses which of the two receives them. Each point adds 1 to that base value of every unit in the hero's army.
- **FR-010a**: In a fight settled without a tactical battle, each assigned point, damage or defense, MUST add 2% to the strength of the hero's army (10 points add 20%).
- **FR-011**: System MUST give the hero its new points when it levels up, and MUST apply assigned points to the army from the next fight.
- **FR-011a**: System MUST let the player assign level points at any time outside a battle. Unassigned points MUST be kept and have no effect. Assigned points MUST NOT be moved or refunded.
- **FR-012**: System MUST keep the experience rules and level thresholds in one configuration, so the project owner can change them without changing the rules themselves.
- **FR-013**: System MUST show each hero's level and experience to the player who owns the hero.
- **FR-014**: System MUST show the experience gained from each battle to both players who took part in it.
- **FR-015**: During a battle between heroes of two players, System MUST show both players both heroes' levels and the boosted unit damage and defense. Outside a battle, System MUST NOT send a hero's level, experience total or level points to the opponent.

### Key Entities _(include if feature involves data)_

- **Hero**: A commander who leads an army. Has a level, an experience total, statistics, and an owner. A defeated hero leaves the board and keeps its experience, level and points until it is bought back.
- **Hero Statistics**: Damage and defense bonuses that belong to one hero, plus its unassigned level points. They change when the player assigns points.
- **Battle Result**: A record of one battle with its winner, the total hit points lost by all units, and whether the losing hero retreated. Used to calculate experience.
- **Experience Threshold**: The total experience required to reach each level from 1 to 200. Increases with each level.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For every battle a hero wins, the experience gained equals 1.2 times the hit points lost in that battle, rounded down, in 100% of tested battles.
- **SC-002**: For every battle a hero loses without retreating, the experience gained is 0 in 100% of tested battles.
- **SC-003**: A hero that retreats from a lost battle gains experience equal to 0.8 times the hit points lost, rounded down, in 100% of tested battles.
- **SC-004**: Heroes never exceed level 200 in any tested sequence of battles.
- **SC-005**: Each level's experience requirement is greater than the previous level's requirement for all levels from 2 to 200.
- **SC-006**: Players can see their hero's current level and experience after every battle without any extra action.

## Assumptions

- "Hit points lost in total" counts the hit points lost by all units on both sides during the battle, since the description says "in total during the battle".
- The experience rules apply to every battle a hero takes part in, including fights against other players, neutral groups, camp guards, and garrisons. Fights without a tactical battle count lost hit points as defined in FR-001a.
- A draw gives each hero 1.0 times the total hit points lost, as stated by the project owner.
- Retreat ends the battle for the retreating side, as the current game does. A hero standing in a town cannot retreat, and a town garrison cannot retreat. Unlike the current game, the retreating hero is not removed while it has units, and the units it still has stay with it.
- Hero statistics do not change health, speed, initiative or range.
- A hero is defeated only when it has no units left; a defeated hero leaves the board, as defined in the approved game rules, and keeps its experience, level and points.
- Experience is stored as a whole number; fractions produced by the multipliers are rounded down.
- The level cap of 200 is fixed and is not configurable by players.
- Hero statistics are a new mechanic. The existing rule that items do not affect stats remains in place.
- Balance values (the experience curve and statistic effects) are set in configuration and may be tuned without a code change.
