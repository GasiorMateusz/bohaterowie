# Feature Specification: Hero Equipment and Artifacts

**Feature Branch**: `004-hero-equipment`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "there is a hero view that shows its siluette with 6 placeholders for artefacts that the hero can have. artifacts can be carried as helmet, boots, left arm equipment, right arm equipment, trousers, chestplate. each item has a different statistics influence e.g can boost demage and defense and the other can boost one but lower the other. If equipment is not used then it can be carried by the hero in their inventory. Inventory can be moved between heroes when they meet, like the units. This features goal is to extend the exisitng item feature, which can be collected but has no influence on the game right now"

## Clarifications

### Session 2026-12-26

- Q: Which artifacts should appear on a map? → A: Each artifact has a level that describes its power. Lower-level artifacts are in each player's start zone, better ones in the neutral zones, and the start zones hold fewer.
- Q: How many of the 12 artifacts lie in each zone by default? → A: 2 in each start zone and 4 in each neutral zone.
- Q: How many artifact levels are there, and where do they appear? → A: Three. Level 1 in start zones, level 2 in neutral zones, level 3 only as a reward for clearing a neutral-zone camp.
- Q: What does clearing a neutral-zone camp give? → A: Either units or one level-3 artifact, drawn for each camp when the map is generated.
- Q: What does a player know about an artifact before taking it? → A: Its name, slot and level, but not its statistic changes.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Equip an artifact and get its effect (Priority: P1)

A hero that has collected an artifact puts it on. From then on the artifact changes the hero's statistics, and therefore how strong the hero's army is in fights.

**Why this priority**: Items currently do nothing. Making a collected item matter is the goal of the feature.

**Independent Test**: Give a hero an artifact with a known effect, equip it, and check that the hero's totals and the units' values in the next fight change by that amount.

**Acceptance Scenarios**:

1. **Given** a hero carries a helmet and the helmet slot is empty, **When** the player equips it, **Then** it moves from the inventory to the helmet slot and its effect applies.
2. **Given** a hero wears an artifact that raises damage and lowers defense, **When** the hero's army fights, **Then** its units deal damage with the raised value and defend with the lowered value.
3. **Given** a hero wears an artifact, **When** the player takes it off, **Then** it returns to the inventory and its effect no longer applies.
4. **Given** a slot is occupied, **When** the player equips another artifact of the same slot, **Then** the two swap places.
5. **Given** a hero carries an artifact and does not wear it, **When** the hero fights, **Then** that artifact has no effect.

---

### User Story 2 - See the hero in the hero view (Priority: P2)

The player opens a view of their hero. It shows a silhouette with six slots (helmet, chestplate, trousers, boots, left arm, right arm), the artifacts carried in the inventory, and the hero's total statistics.

**Why this priority**: This is how the player understands and controls equipment. The effect rules of User Story 1 come first.

**Independent Test**: Open the view of a hero with some artifacts worn and some carried, and check that each appears in the right place with its effects.

**Acceptance Scenarios**:

1. **Given** the player selects their own hero, **When** they open the hero view, **Then** they see the silhouette with all six slots, empty slots included.
2. **Given** the hero view is open, **When** the player picks any artifact, **Then** they see its name, slot and every statistic it raises or lowers.
3. **Given** the hero view is open, **When** the player equips or removes an artifact, **Then** the slots, inventory and totals show the confirmed result.

---

### User Story 3 - Pass artifacts between heroes (Priority: P3)

When two of the player's heroes meet, the player moves carried artifacts from one to the other in the same exchange that moves units.

**Why this priority**: The exchange of items between meeting heroes already exists; it only has to keep working with equipment.

**Independent Test**: Let two heroes meet, move one artifact across, and check that the receiving hero can equip it.

**Acceptance Scenarios**:

1. **Given** two own heroes are adjacent, **When** the player moves a carried artifact and confirms, **Then** the other hero carries it.
2. **Given** an artifact is worn, **When** the player opens the exchange, **Then** it cannot be transferred until it is taken off.
3. **Given** a hero meets a town garrison, **When** the player opens the exchange, **Then** no artifacts can be moved to the garrison.
4. **Given** the exchange would overfill a hero's inventory, **When** the player confirms, **Then** nothing changes and the player is told why.

### Edge Cases

- A worn artifact cannot be taken off into a full inventory. Swapping it with a carried artifact of the same slot is still possible.
- An artifact found while the inventory is full stays on the map, as today, even if its slot on the hero is empty.
- A defeated hero drops all artifacts, worn and carried, by the existing drop rule.
- Lowered statistics never take damage, health, speed or hero movement below 1, or defense or initiative below 0. Initiative never rises above the game's highest level.
- A movement change takes effect when the hero's movement is next renewed, so swapping or passing boots cannot give extra movement in the same turn.
- Equipment cannot be changed while the hero is in a battle. A rejected change leaves everything as it was.

- If the hero clearing a camp has a full inventory, the camp's artifact is left on the camp's tile, where the hero now stands, like any item that does not fit.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Each hero MUST have six equipment slots: helmet, chestplate, trousers, boots, left arm and right arm, each holding at most one artifact.
- **FR-002**: Each artifact MUST belong to exactly one slot and MUST be wearable only there.
- **FR-003**: Each artifact MUST have a fixed set of statistic changes, each positive or negative. Artifacts can change unit damage, defense, health, speed and initiative, and hero movement per turn.
- **FR-004**: The game MUST offer artifacts for all six slots, including some that only raise statistics and some that raise one and lower another. The existing amulet, ring, banner and horn are replaced by these.
- **FR-005**: Only worn artifacts MUST affect the game. Their changes add up with each other and with the hero's level bonuses. Unit statistics change for every unit in that hero's army; movement changes for the hero.
- **FR-006**: Changes to damage and defense MUST also count in fights settled by the strength formula, at the same rate as level points (+1 = +2% army strength, -1 = -2%).
- **FR-007**: A newly collected artifact MUST go to the inventory; it is not equipped automatically.
- **FR-008**: The player MUST be able to equip, swap and remove artifacts of their own heroes whenever the hero is not in a battle.
- **FR-009**: A hero MUST be able to carry at most 6 artifacts in the inventory. Worn artifacts do not count, so a hero holds up to 12.
- **FR-010**: The number of artifacts on a map MUST be a map generation setting, 12 in total by default. By default each start zone holds 2 and each neutral zone 4. Artifacts lying in start zones are level 1 and those lying in neutral zones are level 2. Level 3 artifacts never lie on the map at the start; they are only given for clearing a neutral-zone camp. Each neutral-zone camp rewards either units, as today, or one level-3 artifact, drawn for each camp when the map is generated, so a map can have none, one or two. Camp artifacts are not part of the 12. Start-zone camps give units only. Both start zones get the same artifacts, so neither player begins with an advantage. A setting that does not fit on the map MUST be reported as an error.
- **FR-011**: The player MUST be able to open a hero view showing the silhouette, six slots, inventory and total statistic changes.
- **FR-012**: Carried artifacts MUST be transferable between meeting heroes in the same all-or-nothing exchange as units. Town garrisons cannot hold artifacts.
- **FR-013**: The server MUST validate every equipment change and transfer; a rejected request changes nothing.
- **FR-014**: The opponent MUST NOT learn which artifacts a hero wears or carries. During a battle both players see the resulting unit values, as they already do for level bonuses.
- **FR-015**: Each artifact type MUST have a level that describes its power; there are three levels, and a higher level means a stronger effect. The level is shown with the artifact's statistic changes.
- **FR-016**: For an artifact on a visible tile, including a camp's reward, a player MUST see its name, slot and level, and MUST NOT see its statistic changes until one of their heroes holds it.

### Key Entities

- **Artifact**: a single collectible object on the map or held by a hero; has a type.
- **Artifact type**: name, slot, level and statistic changes.
- **Hero equipment**: the six slots of one hero.
- **Inventory**: the artifacts a hero carries but does not wear.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A player can open the hero view and equip a collected artifact in under 15 seconds on a phone screen.
- **SC-002**: 100% of artifact types produce in a fight exactly the statistic changes shown in their description.
- **SC-003**: In a playtest, a first-time player can say which slot an artifact goes into and what it changes without help.
- **SC-004**: No artifact is ever duplicated or lost by equipping, swapping or transferring.

## Assumptions

- Left arm and right arm are separate slot types (for example a shield and a weapon); no artifact fits both, and none needs two hands.
- Artifacts are found on the map or won from camps. There is no shop, crafting, selling, set bonus.
- Meeting rules are the existing ones: two own heroes on adjacent tiles.
- Equipping costs no movement and no turn.
- Fights settled by the strength formula count only damage and defense changes; health, speed and initiative matter in tactical battles only.
- Art is limited to a simple silhouette and slot icons.
- This changes approved scope ("items do not affect stats", inventory of 3, 4 items per map), so the project documents need updating during planning.
