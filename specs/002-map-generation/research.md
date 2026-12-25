# Research: Zone-Based Map Generation

**Date**: 2026-12-25
**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

All NEEDS CLARIFICATION items were resolved in the spec's Clarifications session (layout fixed in code, server-side route calculation, one guard strength per map, 100-seed limit, 25–35% obstacle share). The items below cover the remaining technical choices.

## 1. Zone generation method

**Decision**: Grow zones from seed points on the grid to target sizes, using the seeded RNG; the ring layout (four zones, four connections) is a fixed table in code.

**Rationale**: Gives organic zone shapes that vary with the seed (FR-009) while keeping sizes controllable through the balance config (relative sizes). Each zone is connected by construction, and a final check confirms it (FR-003).

**Alternatives considered**:

- Voronoi partitioning of random points: simple, but sizes are hard to control and shapes can be thin.
- Hand-drawn templates with random rotation/flip: easy to verify but gives little variety and conflicts with "shape varies with the seed".
- Heroes III-style recursive partitioning: more complex than needed for four zones.

## 2. Barriers without diagonal gaps

**Decision**: A barrier is every non-zone tile that touches two zones (orthogonally or diagonally). A final check confirms that no two zone tiles on different sides can be reached by a diagonal step across barrier tiles.

**Rationale**: FR-004 and the edge case "barriers touching only at a corner must not leave a diagonal way through". Checking with the same neighbor rule the movement code uses keeps the two consistent.

**Alternatives considered**:

- Orthogonal-only movement: rejected; the spec says diagonal steps cost the same, so diagonals must be blocked as well.
- Post-hoc repair by filling corners: possible, but the final check is simpler to reason about and test.

## 3. Passage placement and guard strength

**Decision**: Each connection gets one passage tile on the shared border, chosen from border tiles that touch no third zone and whose removal does not let a hero slip past the guard. One guard strength is drawn per map from the configured range of the connections and applied to every passage.

**Rationale**: Matches FR-005, FR-006 and the edge cases; equal guards keep both start zones fair (FR-008).

**Alternatives considered**:

- Independent strength per passage: rejected by the Clarifications (Q3).
- Passage width > 1: rejected by FR-005.

## 4. Fairness and reachability check

**Decision**: After generation, run one final check covering FR-003 to FR-008. Reuse `reachability.ts` for the object and town reachability rule, extended so that start-zone objects are reachable without crossing a passage tile.

**Rationale**: FR-010 requires checking every finished map. A single check keeps the rule in one place.

**Alternatives considered**: Checking during placement only: rejected; it is harder to keep correct as steps change.

## 5. Route search over known tiles

**Decision**: Dijkstra-style search (binary heap, small grid) over tiles the requesting player has discovered, with costs from the entered tile; diagonal steps cost the entered tile's cost. Only the cheapest route and its total are returned.

**Rationale**: Costs are small non-negative integers and the grid is at most 32 × 32 (1,024 tiles), so a simple heap-based search answers well within the performance target. Server-side search keeps authority (Clarifications Q2).

**Alternatives considered**:

- Client-side search with per-tile costs: rejected by the Clarifications (Q2) and by constitution principle I.
- A* with a heuristic: possible, but the heuristic must respect minimum tile costs; not worth the extra rule for a grid this size.

## 6. Movement with variable costs

**Decision**: A step is allowed only if the hero has at least the entered tile's cost left; points are deducted on the step. A route stops at the first step that cannot be paid, and the rest of the points are lost at turn end (spec edge case).

**Rationale**: Directly follows FR-015 and User Story 4.

**Alternatives considered**: Partial moves or carrying points into the next turn: rejected; the spec states the points are lost.

## 7. Configuration validation

**Decision**: Extend `MapBalance` and `validate-balance.ts`. Validation runs at startup and names the offending field or layout problem (User Story 5, AC 3). Map size range 20 to 32 and seed limit 100 are validated bounds.

**Rationale**: Existing single validated config (FR-013, constitution POC constraints).

**Alternatives considered**: Separate layout config file: rejected; one validated config is the rule.
