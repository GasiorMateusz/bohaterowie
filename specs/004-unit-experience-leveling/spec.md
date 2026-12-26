# Feature Specification: Unit Experience and Levels

**Feature Branch**: `004-unit-experience-leveling`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "unit can gain experience from the battle similar way the hero does. total exp gained from the combat is the same value as the user gets but it is divided among all units that left. Units can have up to 3 lvl of exp, each lvl boost some of their stats, next lvl requires more exp"

## Clarifications

### Session 2026-12-26

- Q: What does each unit level boost? → A: Level 1: +1 defense. Level 2: +1 damage. Level 3: +1 damage and +1 speed. The boosts add up.
- Q: What happens when fresh recruits join veterans of the same type? → A: The experience is averaged over the joined stack.
- Q: Do unit levels count in fights settled by the formula? → A: Yes, each level adds 10% to that stack's strength.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Surviving units share the experience of a fight (Priority: P1)

After a fight, the army's surviving units earn experience. The army earns the same amount as its hero earns from that fight (`specs/003-hero-experience-leveling/spec.md`), and that amount is divided equally among all units that are left. The hero still receives its full amount; the units' share is not taken from it.

**Why this priority**: Experience is the core of the feature. Levels and stat boosts depend on it.

**Independent Test**: Win a fight with a known number of lost hit points and known survivors, then check the experience of each surviving stack.

**Acceptance Scenarios**:

1. **Given** a hero wins a fight that gives it 120 experience and 8 militia and 4 archers survive, **When** the fight ends, **Then** each of the 12 units earns 10: the militia stack gains 80 and the archer stack gains 40.
2. **Given** the same 120 experience and only 4 units survive, **When** the fight ends, **Then** each of them earns 30.
3. **Given** a side loses a fight without retreating, **When** the fight ends, **Then** its surviving units earn nothing.
4. **Given** a hero retreats, **When** the retreat completes, **Then** the surviving units share the same reduced amount that the hero earns.

---

### User Story 2 - Units gain up to 3 levels that boost their stats (Priority: P2)

A unit starts at level 0 and can reach level 3. Each level needs more experience than the one before it and makes the unit stronger in battle.

**Why this priority**: Levels are what make unit experience matter, but they need experience first.

**Independent Test**: Give a stack enough experience for each threshold and compare its battle values with those of a fresh stack of the same type.

**Acceptance Scenarios**:

1. **Given** a level 0 stack just below the first threshold, **When** it earns enough experience, **Then** it becomes level 1 and fights with the level 1 boost.
2. **Given** one large gain that crosses two thresholds, **When** it is applied, **Then** the stack goes straight to the higher level.
3. **Given** a level 3 stack, **When** it earns more experience, **Then** it stays at level 3.
4. **Given** a level 3 stack, **When** it fights a tactical battle, **Then** each of its units has +1 defense, +2 damage and +1 speed over a fresh unit of its type.
5. **Given** a level 2 stack of strength 10, **When** it fights a neutral group, **Then** it counts as strength 12.
6. **Given** a fresh stack and a veteran stack of the same type and size, **When** they fight under the same conditions, **Then** the veteran stack performs measurably better.

---

### User Story 3 - Player sees unit levels (Priority: P3)

The owner sees the level and the progress of every stack in a hero's army or garrison, and sees after a fight how much experience the units earned.

**Why this priority**: The player can decide which units to protect only if the levels are visible. The rules work without it.

**Independent Test**: Level up a stack and check the army view, the fight report, and what the opponent receives.

**Acceptance Scenarios**:

1. **Given** a player's army, **When** the player looks at it, **Then** each stack shows its level and the experience still needed for the next one.
2. **Given** a battle between two players, **When** it is shown, **Then** both players see the level and boosted values of the stacks on the battlefield.
3. **Given** no battle between them, **When** the opponent's state is sent to a player, **Then** it contains no unit experience or levels.

---

### Edge Cases

- A stack loses units in a fight: the dead units take their share of the stack's experience with them before the new award is added.
- A stack is wiped out: its experience is gone.
- No unit survives: nobody earns unit experience.
- The amount cannot be divided evenly: each stack's share is rounded down.
- Fresh recruits join veterans of the same type: the experience is averaged over the joined stack, so the stack's level can drop. For example, 5 units with 45 each joined by 5 recruits become 10 units with 22.5 each, which is level 1.
- Units move between two heroes or a garrison: they take their per-unit experience with them.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: After every fight, the system MUST give each side's surviving units, together, an amount equal to what the hero rules give for that fight (win, draw, retreat, or loss percentage of the hit points lost). The hero's own amount MUST NOT change.
- **FR-002**: The system MUST divide that amount equally among the individual surviving units, counted across all stacks, and round each stack's share down to a whole number.
- **FR-003**: A town garrison that fights without a hero MUST earn unit experience by the same rules.
- **FR-004**: Neutral groups and camp guards MUST NOT earn experience or have levels.
- **FR-005**: All units of one stack MUST have the same experience and level.
- **FR-006**: A stack that loses units MUST lose experience in the same proportion, so its per-unit experience does not change from losses alone.
- **FR-007**: Units moved between heroes and garrisons MUST keep their per-unit experience. When they join units of the same type, the joined stack MUST hold the sum of both experience totals, and its level MUST follow from the average per unit.
- **FR-008**: Newly recruited, rewarded, and starting units MUST have no experience.
- **FR-009**: Units MUST have levels 0 to 3. The total experience needed per unit MUST be 15 for level 1, 45 for level 2, and 105 for level 3.
- **FR-010**: Each level MUST boost the unit's battle values, adding to the boosts of the levels below it: level 1 gives +1 defense, level 2 gives +1 damage, and level 3 gives +1 damage and +1 speed. Health and initiative MUST NOT change.
- **FR-011**: Unit boosts MUST add to the hero's damage and defense points, not replace them.
- **FR-012**: In a fight settled without a tactical battle (neutral group, camp guard), each level MUST add 10% to the strength of that stack (level 3 adds 30%). The hero's formula bonus MUST then apply to the whole army as before.
- **FR-013**: A level reached from a fight MUST apply from the next fight, including a garrison fight that follows immediately.
- **FR-014**: The level thresholds and boosts MUST be kept in the same configuration as other balance values.
- **FR-015**: The system MUST show the owner each stack's level and experience, and show unit experience earned after each fight.
- **FR-016**: The system MUST NOT send unit experience or levels to the opponent, except the levels and boosted values of stacks in a battle between the two players.

### Key Entities

- **Unit Stack**: Units of one type in a hero's army or a garrison. Has a count and now also an experience total; its level follows from experience per unit.
- **Unit Level**: A rank from 0 to 3, with the experience it needs and the boost it gives.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In 100% of tested fights, the experience given to a side's units is no more than the hero-rule amount, and less than it by under 1 point per surviving stack.
- **SC-002**: No tested sequence of fights, losses, recruiting, and transfers raises a unit above level 3 or creates experience that was not earned in a fight.
- **SC-003**: With starting armies, a unit that survives every fight can reach level 1 within its first 2 fights and level 3 within one 15-turn match of regular fighting.
- **SC-004**: A player can tell the level of every stack in their army without any action beyond opening the army view.

## Assumptions

- "The same value as the user gets" means the amount the hero earns from the fight.
- "All units that left" means all units still alive after the fight.
- "Up to 3 levels" means three levels above the fresh unit (0, 1, 2, 3).
- The thresholds (15, 45, 105) are proposals. A starting army beating a weak neutral group earns roughly 10 to 15 per unit. The project owner can tune them.
- Experience is kept per match only, like all match state.
- Unit levels do not change unit cost, the recruit pool, or the turn-limit score.
- This feature builds on hero experience (specification 003) being in place.
