# Feature Specification: Zone-Based Map Generation

**Feature Branch**: `002-map-generation`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "map creation engine. Research how the Heroes of Might and Magic 3 random map generator works. In short: the map is divided into biomes separated by obstacles, with stronger units guarding the passages."

**Background**: [Research on the Heroes III generator](heroes3-rmg-research.md)

**Changes to the approved POC**: This feature replaces scattered obstacles and the split of objects into two map halves with zones, barriers and guarded passages. It changes the obstacle share (about 15%), town placement (opposite 5 × 5 corners) and the reachability rule in section 1.2 of `docs/08_execution_plan.md`, and adds passage guard strength as a new balance value. Terrain now affects movement cost, which changes the rule that every step costs one movement point (document 05) and how decisions D4, D5 and D8 apply. The map size stays 20 × 20 by default and becomes configurable.

## Clarifications

### Session 2026-12-25

- Q: Should the project owner be able to change only the values of the built-in zone layout, or also its shape (number of zones and which zones connect)? → A: Values only; the ring layout is fixed in code, and configuration changes sizes, biomes, movement costs and guard strength ranges.
- Q: When a player asks what a route will cost, should the server calculate the cheapest route and its total cost and send it back, or send the cost of each discovered tile for the client to add up? → A: The server calculates the cheapest known route and its total cost on request and sends them back; the client only displays the result.
- Q: If guard strengths are random per passage, should the two start zones still be guaranteed equal guard strengths? → A: Yes; one strength is drawn per map from the configured range and applied to every passage on that map (FR-006).
- Q: How many starting seeds should the server try before it refuses to start a match? → A: 100 seeds (configured limit).
- Q: Does the 25–35% obstacle figure cover barrier tiles together with obstacles inside zones, or only the inner obstacles? → A: Barriers and inner obstacles together cover 25–35% of the map.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Play on a map divided into zones (Priority: P1)

Two players start a match on a map made of separate zones. Impassable barriers follow the zone borders, and narrow passages connect the zones. Each player's town is in their own start zone.

**Why this priority**: The zones are the core of the feature and already change how the map is explored and contested.

**Independent Test**: Generate maps and check the zones, barriers and passages; start a match and walk from one town to the other.

**Acceptance Scenarios**:

1. **Given** a new match, **When** the map is generated, **Then** it has the zones and connections of the configured layout, and the two towns are in different start zones.
2. **Given** two zones, **When** a hero tries to get from one to the other, **Then** the only ways are through passages, with no diagonal gaps in the barriers.
3. **Given** two matches with different seeds, **When** their maps are compared, **Then** zone borders, passage positions and object positions differ.
4. **Given** the same seed and configuration, **When** the map is generated twice, **Then** both maps are identical.

---

### User Story 2 - Break through a guarded passage (Priority: P2)

A strong neutral group stands in each passage. A player has to build up an army to get past it. Once beaten, the passage stays open.

**Why this priority**: Guards give the zones their strategic value: a safe start, then a choice of when to push out.

**Independent Test**: Send a weak army and then a strong army into a passage.

**Acceptance Scenarios**:

1. **Given** a guarded passage, **When** a hero moves into it, **Then** the hero fights the guard under the existing rules for neutral groups.
2. **Given** a guard in a passage, **When** a hero looks for a way around it, **Then** there is none.
3. **Given** a defeated guard, **When** either player's hero moves through the passage, **Then** it passes freely.
4. **Given** a new map, **When** guard strengths are compared, **Then** every passage guard is stronger than every guard inside a start zone.

---

### User Story 3 - Get a fair and worthwhile start (Priority: P3)

Both players get start zones of similar size with the same contents. Zones without a town hold richer rewards.

**Why this priority**: Without fairness the match is decided by the seed, and without richer neutral zones there is no reason to break through.

**Independent Test**: Generate many maps and compare the two start zones and the neutral zones.

**Acceptance Scenarios**:

1. **Given** a generated map, **When** the start zones are compared, **Then** they have the same number of each object, the same total rewards and equally strong passage guards.
2. **Given** a start zone, **When** its player explores it, **Then** every object in it can be reached without fighting a passage guard.
3. **Given** a generated map, **When** contents are compared, **Then** each neutral zone offers more than each start zone.

---

### User Story 4 - Choose a route by terrain (Priority: P4)

Some biomes slow heroes down. A player sees what a route costs and chooses between a short route over rough terrain and a longer, easier one.

**Why this priority**: It makes biomes matter in play, but zones, guards and fairness work without it.

**Independent Test**: Move a hero across two biomes with different costs and compare the preview with the points spent.

**Acceptance Scenarios**:

1. **Given** a hero next to a discovered tile with cost 2, **When** it steps there, **Then** it spends 2 movement points, also for a diagonal step.
2. **Given** a hero with 1 point left, **When** the next tile costs 2, **Then** the hero does not move and keeps its point until the turn ends.
3. **Given** two routes to a discovered tile, **When** the player selects it, **Then** the proposed route is the one with the lowest total cost, and the cost is shown.
4. **Given** a route across undiscovered tiles, **When** the hero walks it, **Then** each step costs what the real terrain costs, and the route stops when the next step cannot be paid.

---

### User Story 5 - Tell biomes apart and change the layout (Priority: P5)

Each zone has its own biome, so players can see where one zone ends and another begins. The project owner can change the layout values in the configuration.

**Why this priority**: This adds variety and eases balancing, once the maps themselves work.

**Independent Test**: Look at a map on a phone; change a zone's size and a guard's strength and generate again.

**Acceptance Scenarios**:

1. **Given** a discovered part of the map, **When** a player looks at it, **Then** tiles of different biomes look different.
2. **Given** a changed layout value, **When** the server restarts, **Then** new maps use it.
3. **Given** an impossible layout, **When** the server starts, **Then** it refuses to start and names the problem.

### Edge Cases

- Barriers that touch only at a corner must not leave a diagonal way through.
- A passage must not sit where it touches a third zone or where a hero could slip past its guard.
- An obstacle or object must never cut off part of a zone.
- A seed that cannot produce a valid map is replaced by the next one; after 100 seeds (a configured limit), the match does not start and an explicit error is reported.
- A hero that draws against a passage guard stays outside, and the guard keeps its losses.
- A hero dropping items next to a passage must not end up with items that cannot be reached.
- A hero with points left but too few for the next step stops its route; the remaining points are lost when the turn ends.
- An attack on a hero, guard or town costs the movement cost of the target tile.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The server MUST build each map from a layout that lists zones (role, relative size, biome, contents) and connections (which two zones, guard strength).
- **FR-002**: The default layout MUST have two start zones and two neutral zones connected in a ring, so that there are two routes between the towns.
- **FR-003**: Every map tile MUST belong to one zone or to a barrier, and each zone MUST be one connected area.
- **FR-004**: Barriers MUST leave no way between zones other than the passages, including diagonal steps.
- **FR-005**: Each connection MUST produce exactly one passage, one tile wide, occupied by a guard.
- **FR-006**: Passage guards MUST follow the existing neutral group rules. Each map draws one guard strength from the configured range of the connections, and every passage on that map gets this same strength, so both start zones face equal passage guards (FR-008).
- **FR-007**: Every object and both towns MUST be reachable once guards are beaten; every start zone object MUST be reachable from its town without beating a passage guard.
- **FR-008**: The two start zones MUST have equal object counts, equal reward totals and equal passage guard strengths, and sizes within 10% of each other.
- **FR-009**: Zone shapes, passage positions and object positions MUST vary with the seed, and the same seed and configuration MUST give the same map.
- **FR-010**: The server MUST check every finished map against FR-003 to FR-008 and MUST NOT use a map that fails.
- **FR-011**: Each zone MUST have a biome that decides how its ground and obstacles look and what it costs to enter its tiles.
- **FR-012**: The map size MUST be configurable from 20 × 20 to 32 × 32, with 20 × 20 as the default. One layout MUST work at every supported size.
- **FR-013**: The layout values (zone sizes, biomes, guard strength ranges), map size, biome movement costs and the seed limit (100) MUST be values in the single validated server configuration. The zone count and the connections between zones are fixed by the built-in layout and MUST NOT be configurable.
- **FR-014**: A player MUST NOT receive any information about tiles, zones or guards they have not discovered, and the seed MUST NOT be sent to players.
- **FR-015**: A step MUST cost the movement cost of the tile entered, the same for orthogonal and diagonal steps. A step MUST NOT happen if the hero has fewer points than it costs.
- **FR-016**: Players MUST see the movement cost of discovered terrain and of a proposed route before confirming it, and the proposed route MUST be the shortest one in steps over what they know, straight where possible, avoiding known obstacles. Each undiscovered tile counts as one point and is open until the hero reaches it. Visible neutral groups are obstacles for the route, except as the target: a fight with one starts only when the player chooses it as the target. The server calculates the proposed route and its cost on request; the client only displays them.
- **FR-017**: Accepting or rejecting a route MUST NOT depend on the cost of undiscovered tiles.
- **FR-018**: Both start zones MUST use the same biome.

### Key Entities

- **Map layout**: the description a map is built from: zones and connections.
- **Zone**: a connected area with a role (start or neutral), size, biome and contents.
- **Biome**: a terrain kind with its look and movement cost.
- **Connection**: a link between two zones with a guard strength.
- **Barrier**: impassable tiles separating zones.
- **Passage**: the single tile where a connection crosses a barrier.
- **Passage guard**: the neutral group standing on a passage.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In 1,000 generated maps, none allows moving between zones outside a passage.
- **SC-002**: In 1,000 generated maps, all meet the reachability and fairness rules.
- **SC-003**: With the default configuration, at least 999 of 1,000 starting seeds yield a map within the seed limit.
- **SC-004**: A match starts within 1 second of both players being ready.
- **SC-005**: In a playtest, a player can break through a first passage between turn 2 and turn 6.
- **SC-006**: The project owner can change the layout values, map size and movement costs without changing game rules.
- **SC-007**: In a phone test, the points a hero spends on a route over discovered tiles always match the cost shown in the preview.

## Assumptions

- The goal is the idea behind Heroes III's generator, not a copy of it. Teleports, underground, water, treasure value budgets and a template editor are out of scope.
- One built-in layout is enough for this feature.
- Obstacles inside zones remain; barriers and inner obstacles together cover about 25–35% of the map.
- Proposed guard strengths, to be tuned in playtests: passages 22–28, neutral groups inside start zones 8–12, neutral groups in neutral zones 12–20. The starting hero army is 13 (10 militia, 3 archers), as in the current configuration.
- Object totals stay as today (6 Gold piles, 4 Wood piles, 4 camps, 6 neutral groups, 4 items). Each start zone gets 1 Gold pile, 1 Wood pile, 1 camp and 1 neutral group; each neutral zone gets 2 Gold piles, 1 Wood pile, 1 camp, 2 neutral groups and 2 items. Passage guards are extra.
- A beaten passage guard gives the same reward as any neutral group.
- Proposed biomes and costs, to be tuned in playtests: grassland (both start zones) 1, forest 1, swamp 2; passages 1. The two neutral zones use forest and swamp, so one route is harder than the other for both players.
- Movement points per turn stay at 8, and the turn limit stays at 15, at every map size. Larger maps are supported but not balanced.
- Object totals do not grow with the map size.
- Showing a proposed route's cost needs a route-preview request and response in the protocol; the project owner agreed to this (see Clarifications).
- Fog of War and combat rules do not change. Passage guards are resolved automatically, also under the tactical combat feature (001).
