# Feature Specification: Tactical Hex Combat Between Players

**Feature Branch**: `001-tactical-combat`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "new feature: between players combat is not autoresolved anymore. It has its own hex plane and units which can move and fight. Melee and range units. combat plane is randomized as well and can have hexes on which units can't stand. Each unit have initiative which tells in which order this unit moves. Initiative starts from 5 and ends on 0. One tour go throug all levels of initiative starting from 5 to 0. When initiative is 5 all units with this level can move. When all finish their move then initiative goes to 4 and another units can move. it continues till 0 and then next round is strated from intiative 5. militia has 1 initiative, archers 2, knight 4. All units have speed parameter which tells how many hexes they can move. Each unit can move, wait (skips it is move), defense - don't move but gets +1 defense point. Attack melee when the enemy is in the range of movement and the movement ends next to the enemy then they attack. range units have also range parameter which tells when they can shoot enemy. All units have also health. Each unit on the map is representing the total number of this unit type. range units can also move instead of attack. compat map is 8x8. All these mentioned parameters has to be easly parametrized and configurable"

**Changes to the approved POC**: This feature replaces automatic resolution for fights between players. The project is moving beyond the POC, and the tactical combat exclusion has been removed from `docs/05_implementation_plan.md`. This feature changes decisions D8, D10, D15 and the combat formula in `docs/08_execution_plan.md` as far as they apply to player-against-player fights.

## Clarifications

### Session 2026-12-25

- Q: When a stack chooses Defend, should its +1 defense last until that stack acts again, or until the next round starts? → A: Until that stack's next activation (FR-020).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Fight an opponent on a battlefield (Priority: P1)

When a player's hero attacks the opponent's hero, both players can open the same 8 × 8 hex battlefield. Each unit type in an army appears as one stack with its unit count. Initiative levels go in order, and stacks on the same level can be moved at the same time. A player moves their stacks and attacks in melee until one side has no units left, and the result carries back to the world map.

**Why this priority**: This is the core of the feature. With only movement, melee and initiative, players can already fight a complete battle that they control.

**Independent Test**: Start a match, attack one hero with the other using melee-only armies, play the battle to the end on two clients, and check that survivors and the winner appear on the world map.

**Acceptance Scenarios**:

1. **Given** two enemy heroes with units, **When** one moves into the other, **Then** both players see the same battlefield with the two armies on opposite sides and no automatic result.
2. **Given** a knight stack (initiative 4) and a militia stack (initiative 1), **When** a round starts, **Then** the knight acts before the militia.
3. **Given** all stacks of the current initiative level have acted, **When** the last one finishes, **Then** the next lower level that has a living stack becomes active.
4. **Given** level 0 has finished, **When** stacks remain on both sides, **Then** a new round starts at level 5.
5. **Given** a melee stack with speed S and an enemy next to a free hex at most S steps away, **When** the player chooses to attack, **Then** the stack moves to that hex and attacks.
6. **Given** one side has lost its last stack, **When** the attack resolves, **Then** the battle ends, survivors return to their hero or garrison, and the world map effects of a win or defeat apply.
7. **Given** a stack that is not active, or that belongs to the opponent, **When** a player tries to command it, **Then** the command is rejected and nothing changes.
8. **Given** a running battle, **When** another hero attacks an enemy, **Then** that hero is locked and its battle starts after the first one ends.

---

### User Story 2 - Shoot with ranged units (Priority: P2)

A player with archers shoots enemies within the archers' range without moving, or moves the archers instead of shooting.

**Why this priority**: Ranged units give the battle its main tactical choice, but a melee-only battle is already playable.

**Independent Test**: Start a battle with archers, shoot a target inside range, try a target outside range, and move instead of shooting.

**Acceptance Scenarios**:

1. **Given** an active ranged stack and an enemy within its range, **When** the player shoots, **Then** the enemy takes damage, the shooter stays in place, and its activation ends.
2. **Given** an enemy beyond the range, **When** the player tries to shoot it, **Then** the command is rejected.
3. **Given** an active ranged stack, **When** the player moves it, **Then** it moves up to its speed and cannot shoot during that activation.

---

### User Story 3 - Wait or defend (Priority: P3)

A player who does not want to move or attack with the active stack can skip its activation, or defend to take less damage until it acts again.

**Why this priority**: These choices add depth; battles work without them.

**Independent Test**: In a battle, make one stack wait and another defend, attack the defender, and check the defense bonus before and after the defender's next activation.

**Acceptance Scenarios**:

1. **Given** an active stack, **When** the player chooses Wait, **Then** its activation ends and it does nothing else this round.
2. **Given** an active stack, **When** the player chooses Defend, **Then** it stays in place with +1 defense.
3. **Given** a defending stack, **When** its initiative level comes up again, **Then** the bonus is gone.

---

### User Story 4 - Varied and configurable battles (Priority: P4)

Each battle has a randomly generated battlefield with impassable hexes. The project owner can change unit parameters and battlefield settings in one configuration without changing game rules.

**Why this priority**: Variety and balancing matter after the battle itself works.

**Independent Test**: Start several battles and compare the obstacle layouts; change a unit's speed and initiative in the configuration and check that the next server start uses the new values.

**Acceptance Scenarios**:

1. **Given** a new battle, **When** the battlefield is generated, **Then** it has impassable hexes, no stack starts on one, and the two sides can reach each other.
2. **Given** an impassable or occupied hex, **When** a stack moves, **Then** it cannot stop on it or pass through it.
3. **Given** a changed value in the configuration, **When** the server restarts, **Then** battles use the new value.
4. **Given** an invalid value in the configuration, **When** the server starts, **Then** it refuses to start and names the bad value.

---

### Edge Cases

- An army with no units does not open a battlefield; the existing rules for empty armies (D11) apply.
- A stack that dies before its initiative level comes up does not act.
- A stack with initiative 0 acts last in each round.
- A stack with no legal move or target can still Wait or Defend.
- A melee stack already next to an enemy can attack without moving.
- A hero defending its own town tile leads to two battles in a row: against the hero, then against the garrison with the attacker's survivors (D10).
- A player who refreshes or reconnects during a battle sees the current battlefield, initiative level and active stacks.
- A player who does not reconnect within 60 seconds ends the match in a draw, as outside battle.
- A hero that attacks a hero or town already in a battle waits like any other second battle.
- A player can surrender the match during a battle.
- Commands sent twice, or for a stack that has already acted, do not apply twice.
- If neither side wins within the configured round limit, the battle ends as a draw: both keep their survivors and the attacker stays on its tile.

## Requirements _(mandatory)_

### Functional Requirements

**Starting and ending a battle**

- **FR-001**: Every fight between the two players MUST be played on a battlefield: hero against hero, and hero against a town garrison. Neutral groups and camp guards keep automatic resolution.
- **FR-002**: The world map MUST keep running during a battle. Routes of the battle's participants are cancelled. The fighting heroes and a besieged town MUST be locked: they take no world map commands. All other world map actions stay available.
- **FR-002a**: Only one battle MUST run at a time. A hero whose attack would start another battle MUST stop, be locked, and wait. Waiting battles start automatically, in the order of the attacks, when the earlier battle ends.
- **FR-002b**: The turn MUST NOT end while a battle is running or waiting.
- **FR-003**: The battle MUST end when one side has no units left, or at the round limit.
- **FR-004**: After the battle, survivors MUST return to their hero or garrison, and the existing consequences MUST apply: defeated heroes leave the board and drop items, a winning attacker enters the tile, and a town is captured only after all its defenders are beaten.

**Battlefield**

- **FR-005**: The battlefield MUST be a hex grid of 8 × 8 hexes by default.
- **FR-006**: The server MUST generate each battlefield randomly, with impassable hexes, free starting hexes on opposite sides, and a passable path between the sides.
- **FR-007**: One hex MUST hold at most one stack.

**Stacks**

- **FR-008**: All units of one type in an army MUST form one stack that shows its unit count.
- **FR-009**: Each unit type MUST have these parameters: attack type (melee or ranged), health, defense, speed, initiative (0–5), damage strength, and, for ranged types, range.
- **FR-010**: Damage MUST reduce a stack's total health, and the unit count MUST drop as units die. A stack with no units is removed.
- **FR-011**: The damage of an attack MUST be based on unit count x max(1, damage strength - target defense), with a configurable chance that an attack misses (no damage) or is a critical hit (multiplied damage). This applies to melee attacks, shots and strike backs.
- **FR-011a**: A stack that survives a melee attack MUST strike back, at most once per round. Ranged attacks draw no strike back.
- **FR-011b**: All random results MUST be decided by the server and be reproducible from a seed in tests.

**Turn order**

- **FR-012**: A round MUST go through initiative levels from 5 down to 0, then a new round MUST start at 5. Levels without living stacks are skipped.
- **FR-013**: Each living stack MUST get exactly one activation per round, and a level MUST finish before the next one starts.
- **FR-014**: All stacks on the current level, of both players, MUST be able to act at the same time. Each player decides when to act with each of their stacks.
- **FR-014a**: Battle movement MUST follow world map movement: stacks advance step by step, routes may cross, steps are applied in the order the commands were accepted, stacks never pass through each other, and a blocked step stops the route. If a melee target is no longer where the attack was aimed, the attacker MUST follow the target with its remaining speed and attack if it gets next to it; otherwise its activation ends without an attack.

**Actions**

- **FR-015**: In one activation, a stack MUST perform exactly one of: move, melee attack (with any movement it needs), ranged attack, wait, or defend.
- **FR-016**: Movement MUST be at most the stack's speed in hex steps, around impassable and occupied hexes.
- **FR-017**: A melee attack MUST happen when a melee stack ends its movement next to an enemy. If several enemies are next to that hex, the player chooses the target.
- **FR-018**: A ranged stack MUST be able to shoot an enemy whose hex distance is within its range, without moving, including an adjacent enemy. It MAY move instead of shooting.
- **FR-019**: Wait MUST end the activation with no effect.
- **FR-020**: Defend MUST add a configurable defense bonus (default +1) until that stack's next activation.

**Authority, visibility and interface**

- **FR-021**: The server MUST validate every battle action; a rejected action MUST change nothing.
- **FR-022**: Both participants MUST see the whole battlefield and the stacks in that battle. A battle MUST NOT reveal anything else about the opponent.
- **FR-023**: Each player MUST be able to see the round, the current initiative level, which stacks can act, the reachable hexes and legal targets of the selected stack, and which opponent stacks have not acted yet.
- **FR-024**: The battlefield MUST be usable on a phone in portrait orientation, and the player MUST confirm a move or attack before it is sent.
- **FR-025**: At the end of a battle, both players MUST see the winner and the losses.

**Configuration**

- **FR-026**: All unit parameters, battlefield size, share of impassable hexes, defense bonus, miss chance, critical hit chance and multiplier, and round limit MUST be values in the single validated server configuration.

### Key Entities

- **Battle**: one fight between the two players; has an attacker, a defender, a battlefield, a round, a current initiative level and a result.
- **Battlefield**: the hex grid and its impassable hexes.
- **Battle stack**: the units of one type on one side; has a position, unit count, remaining health, whether it has acted this round, and whether it is defending.
- **Unit type**: the configured parameters shared by all units of that type.
- **Battle action**: a player's choice for an active stack: move, melee attack, shoot, wait or defend.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In all fights between players, no result is decided before the players act.
- **SC-002**: On a stable LAN, a confirmed battle action appears on both phones within 1 second.
- **SC-003**: Two players can finish a battle between starting armies in under 5 minutes.
- **SC-004**: Out of 1,000 generated battlefields, all have a passable path between the two sides and no stack on an impassable hex.
- **SC-005**: The project owner can change any listed parameter in one place, with no change to game rules, and see it in the next server run.
- **SC-006**: In a phone test, both players can tell at any moment which stacks still have to act.
- **SC-007**: A player who reconnects within 60 seconds continues the same battle from the same state.

## Assumptions

- "Range units" means ranged units. Archers are ranged; militia and knights are melee.
- Proposed starting values, to be tuned in playtests:

| Unit    | Type   | Initiative | Health | Damage strength | Defense | Speed | Range |
| ------- | ------ | ---------- | ------ | --------------- | ------- | ----- | ----- |
| Militia | melee  | 1          | 10     | 2               | 1       | 3     | –     |
| Archer  | ranged | 2          | 8      | 3               | 1       | 2     | 4     |
| Knight  | melee  | 4          | 30     | 8               | 4       | 4     | –     |

- Initiative values come from the request; the other values are proposals.
- Impassable hexes cover about 15% of the battlefield, and they do not block shooting.
- Proposed chances: 10% miss, 10% critical hit for 1.5 times the damage, the same for all unit types. Damage is rounded down.
- A waiting battle is cancelled, and its hero unlocked, if its target has been defeated or is no longer next to the attacker.
- The round limit is 30. It is added to prevent an endless battle.
- Wait gives up the activation; it does not postpone it to later in the round.
- Wounded units that survive are fully healed after the battle.
- There is no time limit per action, as there is none for ending a world turn.
- Any stack that survives a melee attack strikes back, including ranged stacks.
- There is no retreat from a battle and no automatic resolve option.
- The existing army strength values still apply to fights against neutral groups and camp guards.
