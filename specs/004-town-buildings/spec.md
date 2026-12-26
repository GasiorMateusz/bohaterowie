# Feature Specification: Town Buildings

**Feature Branch**: `claude/town-buildings-units-1cc1d6`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "town has buildings that can be bought. Each building can be upgraded to higher level. Each building has a different effect. Each level is more expensive. Townhall gives extra gold income each day, one gold per level. Can be upgraded up to 3lvl. each unit has its own building, 1st level enable recruitment of this type so there is no basic weekly unit income in the town without this buildings. When bought then building allows to recruit at this moment half of the weekly income, then it allows to recruit the full number each week. 2nd level increase the unit weekly income. For units buildings there is not 3rd lvl."

## Terms

- **Day**: one turn.
- **Weekly growth**: the number of units added to the town's recruit pool at the start of each week. The description calls it "weekly income".
- **Level 0**: the building has not been bought.

## Clarifications

### Session 2026-12-26

- Q: Should the proposed building prices and level 2 weekly growth be used as the starting balance? → A: Yes, use the Balance Values table as it is.
- Q: Should buildings count toward the score at the turn limit? → A: No, the score stays Gold + Wood + units.
- Q: Should upgrading a unit building to level 2 add recruits right away? → A: No, only weekly growth rises, from the next week.
- Q: Where on the town screen are buildings shown and bought? → A: In the Recruitment tab, each unit building next to its unit, with the Townhall above them.
- Q: Should buying a building ask for confirmation before the resources are spent? → A: Yes, confirm every building purchase.
- Q: Should the town screen open on Recruitment so that buying takes 4 taps? → A: No, keep Garrison first; the limit is 5 taps.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Build a unit building to recruit that unit (Priority: P1)

A player's town starts with no unit buildings, so it offers no recruits. The player buys the building of a unit type. Half of a week's recruits become available at once, and a full week is added at the start of every following week.

**Why this priority**: It replaces the free weekly growth. Without it, a town cannot produce any units.

**Independent Test**: Start a match, check that nothing can be recruited, buy one unit building, recruit from it, and play into the next week.

**Acceptance Scenarios**:

1. **Given** a new match, **When** a player opens their town, **Then** every unit type has zero recruits and zero weekly growth.
2. **Given** enough resources, **When** the player buys level 1 of the militia building, **Then** the price is paid, 4 militia are available at once, and weekly growth for militia is 8.
3. **Given** a militia building bought in week 1 with its 4 recruits unused, **When** week 2 starts, **Then** 12 militia are available.
4. **Given** only the militia building, **When** a new week starts, **Then** no archers or knights are added.
5. **Given** too few resources, **When** the player tries to buy a building, **Then** the purchase is rejected and nothing changes.
6. **Given** a building was already bought or upgraded today, **When** the player tries to buy any other level, **Then** the purchase is rejected and nothing changes.
7. **Given** a building was bought yesterday, **When** the next day starts, **Then** the player can build again.

---

### User Story 2 - Upgrade a unit building (Priority: P2)

A player upgrades a unit building to level 2, at a higher price than level 1, to get more of that unit each week.

**Why this priority**: It adds a choice between a new unit type and more of an owned one, but the game works without it.

**Independent Test**: With a level 1 building, buy level 2 and compare the recruits added at the next week.

**Acceptance Scenarios**:

1. **Given** a level 1 militia building, **When** the player upgrades it, **Then** weekly growth becomes 12 and the recruits available right now do not change.
2. **Given** a level 2 militia building, **When** a new week starts, **Then** up to 12 militia are added.
3. **Given** a level 2 unit building, **When** the player tries to upgrade it again, **Then** the request is rejected and nothing changes.

---

### User Story 3 - Build the Townhall for more daily Gold (Priority: P3)

A player buys and upgrades the Townhall to receive more Gold at the start of every day.

**Why this priority**: An economic option that is independent of recruitment.

**Independent Test**: Buy Townhall levels one by one and compare the Gold received on the following days.

**Acceptance Scenarios**:

1. **Given** no Townhall, **When** a new day starts, **Then** the player receives the base income of 5 Gold and 2 Wood.
2. **Given** a level 1 Townhall, **When** a new day starts, **Then** the player receives 6 Gold and 2 Wood.
3. **Given** a level 3 Townhall, **When** a new day starts, **Then** the player receives 8 Gold and 2 Wood.
4. **Given** a level 3 Townhall, **When** the player tries to upgrade it, **Then** the request is rejected and nothing changes.

### Edge Cases

- A level skips: level 2 cannot be bought before level 1.
- A repeated purchase request (double tap, resend after reconnect) buys one level only.
- The recruit pool still holds at most two weeks of the current growth, so level 2 raises the cap.
- Half of an odd weekly growth is rounded up: 5 archers give 3.
- A building bought on the last day of a week gives its half at once and a full week the next day.
- A level 2 unit building bought on turn 11 or later adds no units, because no further week starts.
- A Townhall level pays out from the next day, not on the day it is bought.
- A purchase is rejected if the player has already pressed "Ready", if the town is under siege, if the town belongs to the opponent, or if the match has ended.
- The starting garrison and hero army are unaffected by the lack of buildings.
- Camps still reward units of a type whose building the player does not own.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Each town MUST offer four buildings: Townhall, Militia building, Archer building, and Knight building.
- **FR-002**: Every town MUST start a match with all buildings at level 0.
- **FR-003**: A player MUST be able to buy the next level of a building in their own town by paying its price. Levels are bought one at a time. The player MUST confirm every purchase before anything is spent; cancelling changes nothing.
- **FR-004**: The Townhall MUST have 3 levels and each unit building 2 levels.
- **FR-005**: Each level of a building MUST cost more than the level below it.
- **FR-006**: A purchase MUST either apply completely or change nothing, and the player MUST be told why it was rejected.
- **FR-007**: A town MUST accept at most one building purchase per day, counting both a new building and an upgrade. The limit resets when the next day starts, and unused days do not add up. A rejected purchase does not use it.
- **FR-008**: Buildings MUST NOT be sold, downgraded, or destroyed during a match.
- **FR-009**: The Townhall MUST add 1 Gold per level to its owner's daily income, on top of the base income.
- **FR-010**: A unit type without its building MUST have no weekly growth and no starting recruit pool.
- **FR-011**: Buying level 1 of a unit building MUST add half of that unit's weekly growth, rounded up, to the recruit pool at once.
- **FR-012**: From the next week on, a unit building MUST add its full weekly growth at the start of each week.
- **FR-013**: Level 2 of a unit building MUST raise weekly growth, without adding recruits at the moment of purchase.
- **FR-014**: Recruiting MUST keep its current rules: units are paid for and move from the pool to the garrison, and the pool holds at most two weeks of growth.
- **FR-015**: The Recruitment tab of the town screen MUST show each unit building next to its unit, with the Townhall above them. It MUST show every building with its current level, its effect, and the price and effect of the next level, or that it is at the highest level. It MUST also show whether the town can still build today.
- **FR-016**: A level that cannot be bought now, because of its price or the daily limit, MUST be visibly unavailable.
- **FR-017**: The opponent's building levels MUST be shown only while their town is within the player's sight, like the rest of the town's details, and MUST NOT leak in any other way.
- **FR-018**: Prices and effects MUST come from the single game balance configuration.

### Balance Values

Starting values for playtesting, confirmed by the project owner. Only the Townhall income and level counts come from the description.

| Building | Level | Price            | Effect            |
| -------- | ----- | ---------------- | ----------------- |
| Townhall | 1     | 5 Gold           | +1 Gold per day   |
| Townhall | 2     | 7 Gold           | +2 Gold per day   |
| Townhall | 3     | 9 Gold           | +3 Gold per day   |
| Militia  | 1     | 6 Gold, 3 Wood   | 8 militia / week  |
| Militia  | 2     | 10 Gold, 5 Wood  | 12 militia / week |
| Archer   | 1     | 8 Gold, 5 Wood   | 5 archers / week  |
| Archer   | 2     | 12 Gold, 8 Wood  | 8 archers / week  |
| Knight   | 1     | 14 Gold, 8 Wood  | 2 knights / week  |
| Knight   | 2     | 20 Gold, 12 Wood | 3 knights / week  |

Level 2 growth is about 1.5 times level 1, rounded up. Townhall prices are low on purpose: a level pays for itself in as many days as its price in Gold, and a match lasts 15 days.

### Key Entities

- **Building**: a kind of improvement in a town (Townhall or one unit building) with a highest level and, for each level, a price and an effect.
- **Town**: now also holds the level of each building and whether it has already built today. Its weekly growth follows from those levels.
- **Recruit pool**: unchanged; the units of each type waiting to be bought.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A player can buy a building from the map screen in at most 5 taps, including the confirmation. The town screen keeps opening on the Garrison tab.
- **SC-002**: For every building, the price and effect of the next level are readable on a phone in portrait orientation without opening another screen.
- **SC-003**: A player with no purchases before turn 1 ends can still afford their first unit building by day 2 at the latest.
- **SC-004**: In 100% of rejected purchases, resources, building levels, and the recruit pool stay unchanged.
- **SC-005**: The opponent learns nothing about a player's buildings while the town is out of sight.

## Assumptions

- The base daily income (5 Gold, 2 Wood) and unit prices stay as they are.
- Capturing a town still ends the match, so buildings never change owner.
- The turn-limit score stays Gold + Wood + units. Buildings add nothing, so late purchases lower the score.
- A building has no prerequisites apart from its own previous level.
- New art for buildings is out of scope; names and text are enough.
- This changes approved balance, the starting state of a town, and the client-server contract. `docs/08_execution_plan.md` section 1 (D1 and 1.2) and `docs/05_implementation_plan.md` must be updated with the implementation.
