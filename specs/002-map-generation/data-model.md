# Data Model: Zone-Based Map Generation

**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Server-side domain types. None of these is sent to clients as-is; the player view in `packages/shared` carries only discovered data.

## MapLayout

The fixed ring layout built into code. Its shape (zone count, connections) is not configurable (FR-013). Its values come from balance config.

| Field       | Type          | Notes                                                     |
| ----------- | ------------- | --------------------------------------------------------- |
| zones       | Zone[4]       | Two start zones and two neutral zones                     |
| connections | Connection[4] | Ring: start A – neutral 1 – start B – neutral 2 – start A |

**Validation**: exactly four zones and four connections; every zone has at least one connection; start zones are not adjacent to each other (so towns are never directly connected); configured sizes sum to a valid share of the map (25–35% barriers plus inner obstacles, FR-003).

## Zone

| Field        | Type                 | Notes                                                 |
| ------------ | -------------------- | ----------------------------------------------------- |
| id           | ZoneId               | Stable within the layout                              |
| role         | 'start' \| 'neutral' | Start zones hold a town                               |
| relativeSize | number               | Weight from config; target share of non-barrier tiles |
| biome        | BiomeId              | Same biome for both start zones (FR-018)              |
| contents     | ZoneContents         | Object counts per the Assumptions section             |

**Invariants**: each zone is one connected area (FR-003); both start zones have equal object counts, reward totals, and sizes within 10% (FR-008).

## Connection

| Field         | Type   | Notes                                                                                      |
| ------------- | ------ | ------------------------------------------------------------------------------------------ |
| zoneA, zoneB  | ZoneId | The two zones it joins                                                                     |
| guardStrength | number | Drawn once per map from the configured range; same for all connections on the map (FR-006) |

**Invariant**: produces exactly one Passage (FR-005).

## Passage

| Field        | Type         | Notes                                                        |
| ------------ | ------------ | ------------------------------------------------------------ |
| coord        | Coord        | Single tile on the shared border                             |
| connectionId | ConnectionId |                                                              |
| guard        | Army         | Neutral group that stands on the tile; removed when defeated |

**Invariants**: one tile wide; touches no third zone; once defeated, the tile is passable for both players (spec US2 AC 3).

## Barrier

Impassable tiles between zones. Not a stored entity; a tile type derived during generation. Invariant: no diagonal gap between zones except through a Passage (FR-004).

## Biome

| Field        | Type                               | Notes                                                 |
| ------------ | ---------------------------------- | ----------------------------------------------------- |
| id           | 'grassland' \| 'forest' \| 'swamp' | Proposed set; spec Assumptions                        |
| movementCost | number                             | grassland 1, forest 1, swamp 2 (proposed); passages 1 |
| look         | string                             | Client-side appearance key, derived from id           |

## Tile (extended)

Existing `World` tile gains:

| Field        | Type            | Notes                                    |
| ------------ | --------------- | ---------------------------------------- |
| zoneId       | ZoneId \| null  | null for barrier tiles                   |
| biome        | BiomeId \| null | null for barriers                        |
| movementCost | number \| null  | Derived from biome; null when impassable |

## RouteQuote (server result, not stored)

| Field     | Type    | Notes                                                                        |
| --------- | ------- | ---------------------------------------------------------------------------- |
| path      | Coord[] | Cheapest route over discovered tiles, first step is not the current position |
| totalCost | number  | Sum of entered-tile costs                                                    |

Produced on request; not kept in state.

## Relationships

- MapLayout 1 — 4 Zone, 1 — 4 Connection
- Connection 1 — 1 Passage
- Zone 1 — 1 Biome reference
- Passage 1 — 1 Army (guard)

## State transitions

- Passage: `guarded` → `open` when its guard is defeated; never returns to `guarded`.
