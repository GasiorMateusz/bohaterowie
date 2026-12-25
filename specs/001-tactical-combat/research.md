# Research: Tactical Hex Combat Between Players

No NEEDS CLARIFICATION items remain. The spec resolves the rules. The decisions below cover the technical choices.

## 1. Hex coordinate system

**Decision**: axial coordinates `{ q, r }` for battle hexes, flat-top orientation, six neighbours, distance `(|dq| + |dr| + |dq + dr|) / 2`. Reuse the shared `Coord` shape (`{ x, y }`) and document that in battle code `x` is `q` and `y` is `r`.

**Rationale**: axial coordinates make distance and neighbours a few integer operations, which keeps the domain simple and deterministic.

**Alternatives considered**:

- Offset coordinates (odd-q / even-q): equally valid, but neighbour and distance formulas need parity checks.
- Reusing the world map's 8-neighbour square logic: the world is square, and the spec requires hexes.
- A new `HexCoord` type: cleaner naming, but it duplicates `Coord` in the shared contract. Rejected for the smallest change; the meaning is documented in `modules/battle`.

## 2. Battlefield generation

**Decision**: generate 8 × 8 from the match's seeded random source. Place impassable hexes at about 15% (configurable, `battlefield.obstaclePercent`). Choose free start hexes on opposite sides (left column for the attacker, right column for the defender). Verify that a path exists between the two start zones using the same passability rules as movement. If the check fails, regenerate with the next random draw, up to a fixed attempt count; if all attempts fail, return an explicit error instead of an unplayable battlefield.

**Rationale**: SC-004 requires a passable path in every battlefield. A bounded retry with an explicit failure satisfies that without silent fallbacks (constitution V).

**Alternatives considered**:

- Build a guaranteed path first, then add obstacles: harder to keep the obstacle share exact, and it biases layouts.
- Accept unreachable sides: violates FR-006 and SC-004.

## 3. Initiative scheduler

**Decision**: a round visits levels 5, 4, 3, 2, 1, 0. At each level, every living stack with that initiative gets one activation. A level is closed when all its stacks have acted or died. Levels with no living stacks are skipped. A new round starts at 5 when level 0 closes and both sides still have stacks.

**Rationale**: matches FR-012 to FR-014 exactly. Acting stacks are tracked per round, so an activation cannot repeat.

**Alternatives considered**: a priority queue of all stacks. Rejected: it does not model "all stacks of a level act together, both players" as clearly, and it makes "Wait gives up the activation" harder to express.

## 4. Movement and simultaneous level actions

**Decision**: a stack's reachable hexes are a breadth-first search limited to its speed, through passable hexes that are not occupied by another stack (its own start hex is allowed). Route commands are applied step by step in command-acceptance order (FR-014a). A step onto an occupied or impassable hex stops the route. Stacks never pass through each other.

**Rationale**: keeps simultaneous same-level moves deterministic from the server's accepted order and matches the world map's route model.

**Alternatives considered**: resolving all moves of a level at once with conflict rules. Rejected: more rules for the same outcome, and the spec explicitly chose command order.

## 5. Damage, miss, critical, strike back

**Decision**: follow FR-011 and the spec's proposed values. Base damage is `unitCount × max(1, damageStrength − targetDefense)`, with defense including the Defend bonus. The server draws one random value per attack for miss (10%) or critical (10%, ×1.5), rounded down. A surviving melee target strikes back once per round through the same formula. Ranged attacks draw no strike back.

**Rationale**: a single formula for shots, melee, and strike back keeps the rules in one module. The random draw is injected, so tests are deterministic.

**Alternatives considered**: separate random draws per stage. Rejected: more draws per attack and harder to reproduce in tests with the same seed.

## 6. Battle lifecycle and the world map

**Decision**: a hero step onto an enemy hero or town starts a battle in `application/battle`. If another battle is running, the new battle is queued and both heroes are locked. Battles start from the queue in attack order when the running one ends. The turn cannot end while a battle is running or queued (FR-002b). A waiting battle is cancelled and its hero unlocked if its target was defeated or is no longer adjacent (spec assumptions).

**Rationale**: keeps the world-map rule ("only one battle at a time") in the application layer, where the match state lives, and the battle domain stays unaware of queues.

**Alternatives considered**: allowing parallel battles. Rejected by FR-002a.

## 7. Two-stage town defense (D10)

**Decision**: a hero attacking a town with a hero inside starts battle one against that hero. If the attacker survives, battle two runs against the garrison with the survivors, as a separate battle that starts immediately after the first. Both battles go through the queue.

**Rationale**: the spec's edge case explicitly describes two battles in a row (D10 changes in the spec).

## 8. Neutral fights keep automatic resolution

**Decision**: camps and neutral groups continue to call `fight()`, which calls `resolveCombat` in `modules/combat`. Only hero-vs-hero and hero-vs-town-garrison fights move to battles.

**Rationale**: FR-001 and the spec's assumptions keep neutral fights automatic. This also keeps the change smallest.

## 9. Battle view and visibility

**Decision**: the battle view is part of the per-player projection (`project-player.ts`). It is sent only to the two participants. It contains the battlefield, both sides' stacks, round, active level, which stacks can act, and reachable hexes and targets for the selected stack. The opponent's unit counts are visible in the battle, as the battlefield is shared (FR-022). Nothing about the battle is in global synchronized state.

**Rationale**: constitution I and FR-022 require filtering before transport. Colyseus Schema is only the transport adapter.

**Alternatives considered**: a shared battle schema visible to both players. Rejected: it would expose a battle to anyone who reads the room state, which D15 already forbids for combat.

## 10. Reconnection

**Decision**: the battle is stored in the same RAM match state as the world. The existing reconnect window (60 s) applies. A player who reconnects receives the current battle view from the projection.

**Rationale**: SC-007 requires continuing the same battle from the same state. No storage change is needed.

## 11. Balance configuration

**Decision**: extend `BalanceConfig` with:

- `units[id].battle`: attack type (`melee` or `ranged`), health, defense, speed, initiative (0–5), damage strength, range (ranged only).
- `battle`: battlefield size (8), obstacle percent (15), defense bonus (+1), miss chance (10%), critical chance (10%), critical multiplier (1.5), round limit (30), and placement attempt count.

Validation runs at startup and rejects invalid values with the field path in the message (spec User Story 4, scenario 4).

**Rationale**: one unit type has one set of parameters, and all values are in one validated object (FR-026). Keeping existing `strength` untouched preserves neutral fights.

**Alternatives considered**: a separate `battleUnits` table. Rejected: two sources of truth for one unit type.

## Decisions that fill gaps in the design documents

These apply to every task in `tasks.md`.

1. **Battlefield shape.** Axial cells in a rectangle of `size` columns and `size` rows, flat-top, odd columns shifted half a hex down (see `isInBounds` in `modules/battle/hex-geometry.ts`). On the wire `x` is `q` and `y` is `r`, so coordinates are never negative. The attacker zone is column `q = 0`; the defender zone is column `q = size - 1`.
2. **Step-by-step battle movement (FR-014a).** Needs state that the tables above do not list: `BattleStack.route` (`{ path, stepsLeft, targetStackId? } | null`), `Battle.routeOrder` (stack ids in command-acceptance order) and `Battle.rngState`. A level cannot close while a route is running.
3. **Strike back once per round (FR-011a).** Needs `BattleStack.hasStruckBack`, reset with `hasActed`.
