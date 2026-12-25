# Research: How the Heroes III Random Map Generator Works

**Date**: 2026-12-25
**Feature**: [spec.md](spec.md)

## How reliable this is

The original generator is closed source. Nothing here comes from its code.

| Label    | Source                                                                                 | What it tells us                                         |
| -------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **H3**   | Community documentation of the template format (Heroes 3 wiki, Horn of the Abyss site) | Behaviour seen from outside, including HotA extensions   |
| **VCMI** | Source code of VCMI, an open-source reimplementation of the Heroes III engine          | An exact algorithm, but not necessarily the original one |

The two template editor pages were only partly readable word for word (about the first 40%). Facts marked
_(unverified)_ come from an automatic summary of the unread part. A 2025 thesis on template-based
generation was too large to download and is not used.

## Summary

The generator does not sculpt terrain and then look for places to put things. It starts from a **graph**:

1. A **template** lists zones (nodes) and connections (edges).
2. The zones are laid out on the map so that connected zones touch.
3. Each tile is assigned to a zone, and the zone borders are sealed with obstacles.
4. Each connection opens one hole in a border and puts a monster on it.
5. Inside each zone, free paths are reserved first, objects and treasures are placed next to them, and the
   rest is filled with obstacles.

Randomness changes the shapes, positions and contents. The template keeps the strategy (who borders whom,
how strong each gate is, where the riches are) under the designer's control.

## 1. Templates

A zone (H3) is one self-contained piece of land with a single terrain type. Its template entry sets:

- a relative size (the real size depends on the map and the other zones);
- a role, such as a player start or a treasure zone;
- towns, mines and terrain;
- monster strength;
- up to several treasure value ranges, each with a density.

A connection (H3) has a value that decides the guard strength, plus a type:

| Type         | Behaviour                                                                 |
| ------------ | ------------------------------------------------------------------------- |
| Standard     | A passage, usually guarded. Too low a value gives no monster              |
| Wide         | Never guarded; on land the two zones share an open border                 |
| Border Guard | Needs keys from tents instead of a fight                                  |
| Fictive      | No passage at all; only pulls the two zones closer together in the layout |

Sources: [Template Editor, Heroes 3 wiki](https://heroes.thelazy.net/index.php/Template_Editor),
[HotA template format](https://h3hota.com/en/template-format).

## 2. Placing zones

**H3**: zones are created one after another in template order, and by default stretch to cover the whole
surface. HotA adds a "zone sparseness" value (lower gives rounder zones) and "zone repulsion". Placement is
best effort: connections are not always satisfied by a shared border, so the game falls back to gates.

**VCMI** ([CZonePlacer.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/CZonePlacer.cpp)):

1. Put the zones on a coarse grid, in random order.
2. Run a force simulation: connected zones attract, overlapping zones and map edges push back.
3. Make several attempts and keep the best one, scored by how many connections became direct borders.
4. Rotate or mirror the result at random.
5. Assign tiles to zones by distance to the zone centre, weighted by zone size. A Penrose tiling groups the
   tiles, which gives irregular borders instead of straight lines. The weights are adjusted over 100
   iterations until each zone has about its target area.

## 3. Barriers between zones

**VCMI** marks every border tile between two land zones as blocked, except on wide connections
([ConnectionsPlacer.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/modificators/ConnectionsPlacer.cpp)).
The blocked area is then grown outwards from borders and map edges, but a tile is only blocked if that
cannot seal off a gap. Finally, obstacle graphics matching the zone's terrain are stamped over the blocked
area, large ones first
([ObstaclePlacer.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/modificators/ObstaclePlacer.cpp)).

The order matters: the area is **blocked logically first**, and decorated later.

## 4. Passages and guards

**VCMI**, for two zones that share a border:

- pick a border tile away from other objects and from third zones, preferably near the zone centres;
- open the passage there and place one guard on it.

If there is no suitable border, the connection becomes a pair of underground gates or monoliths (teleports),
with the guard at the entrance.

### Guard strength

Each guard starts from a **value** (the connection value, or the value of the treasure it protects). The
value is turned into a monster budget using a strength index from 1 to 5, built from the map setting and,
for zone guards only, the zone setting:

```
budget = max(0, value - threshold1) * factor1
       + max(0, value - threshold2) * factor2
```

| Index      | 1    | 2    | 3    | 4    | 5    |
| ---------- | ---- | ---- | ---- | ---- | ---- |
| threshold1 | 2500 | 1500 | 1000 | 500  | 0    |
| factor1    | 0.5  | 0.75 | 1.0  | 1.5  | 1.5  |
| threshold2 | 7500 | 7500 | 7500 | 5000 | 5000 |
| factor2    | 0.5  | 0.75 | 1.0  | 1.0  | 1.5  |

The table is from VCMI's
[ObjectManager.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/modificators/ObjectManager.cpp). The
HotA page describes the same formula, with the same numbers for index 3 _(unverified)_.

- Connection guards use only the map setting, not the zone setting.
- A budget below a minimum gives no guard (2000 in H3 _(unverified)_; configurable in VCMI).
- One creature type is picked from those whose strength fits the budget.
- Count = budget / creature strength, varied by about ±25% when the count is 4 or more.

So a designer never chooses "30 pikemen". They choose how valuable a gate is, and the generator picks who
stands there.

## 5. Filling a zone

**VCMI** works in this order:

1. **Reserve free paths** ("fractalize",
   [Zone.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/Zone.cpp)). Scatter nodes across the zone,
   connect each to the path network, and block tiles that end up too far from any path. This gives winding
   corridors, and guarantees that the zone can be walked.
2. **Place required objects** such as towns and mines.
3. **Place treasure piles**
   ([TreasurePlacer.cpp](https://github.com/vcmi/vcmi/blob/develop/lib/rmg/modificators/TreasurePlacer.cpp)).
   For each value range, the number of piles is `zone area * density / 400`. A pile is filled with random
   objects until its value falls in the range, and gets its own guard if the value passes a threshold (from
   6500 for the weakest setting down to 1333 for the strongest).
4. **Fill what is left with obstacles.**

## 6. Randomness and failure

- VCMI derives all draws from one seed and gives each zone its own generator, so one zone's draws do not
  shift another's. Whether the multi-threaded run is fully deterministic was not verified.
- VCMI retries parts (layout attempts, treasure piles) and falls back (teleports). No whole-map retry was
  found in the files read. A required object that does not fit is logged and skipped.
- Known H3 problems
  ([Random Map, Heroes 3 wiki](https://heroes.thelazy.net/index.php/Random_Map)): players sometimes start
  walled in by obstacles, valuable objects sometimes have no guard or can be walked around, and water maps
  are often unplayable.

Each of these is a failure to **check the finished map**. Our generator should validate and reject.

## 7. What this means for Bohaterowie

The current generator scatters obstacles (15%) and objects over a 20 × 20 map, splits objects evenly
between two halves, and retries until everything is reachable.

| Heroes III idea                   | For us                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Template of zones and connections | Adopt. It is the core of the feature                                                |
| Force-based layout                | Not needed for a few zones; fixed relative positions with random borders are enough |
| Irregular borders                 | Adopt in a simple form: weighted nearest-centre assignment with jitter              |
| Guard value formula               | Not needed; we have 3 unit types, so a strength range per connection is enough      |
| Reserve paths, then add obstacles | Adopt                                                                               |
| Treasure value budgets            | Skip for now; fixed object counts per zone                                          |
| Teleports, underground, water     | Skip                                                                                |

Points specific to our rules:

- **The map is small.** 400 tiles, against 1,296 for the smallest Heroes III map. About four zones fit.
- **Diagonal movement.** Heroes move in 8 directions, so no tile of one zone may touch a tile of another
  even at a corner, except at a passage. A thin diagonal wall leaks.
- **Guards have no zone of control.** A guard stops a hero only on its own tile. A passage must therefore be
  exactly one tile wide, or it can be walked around.
- **The reachability check must change.** It now requires everything to be reachable without crossing a
  guard. With guarded passages, that is true only inside the start zone.
- **Fairness.** Heroes III templates get it from symmetric graphs. We need the two start zones to have the
  same contents and equal passage guards.
