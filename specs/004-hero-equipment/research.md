# Research: Hero Equipment and Artifacts

No unknown technology. These are the design decisions, from reading the current code.

## 1. Where the catalogue lives

- **Decision**: `balance.artifacts`, keyed by type id.
- **Rationale**: balance values must live in one validated server config. The client already receives
  it at build time (`__BALANCE__`), so it needs only type ids at run time.
- **Consequence**: the stat values are in the client bundle. FR-016 is therefore a display rule: the
  UI shows no changes for an artifact on the map. A name identifies its values anyway.
- **Alternative**: send full artifact data in every view. Rejected: more protocol for public rules.

## 2. Hero state

- **Decision**: keep `inventory: ItemId[]`, add `equipment: Partial<Record<ArtifactSlot, ItemId>>`;
  `GameState.items` stays the id to type registry.
- **Rationale**: pickup, drop and exchange keep working on ids.

## 3. Applying stat changes in battle

- **Decision**: damage and defense join the existing `damageBonus` and `defenseBonus`. Health, speed
  and initiative become per-stack changes, read through one `effectiveProfile(stack, profile)` used
  by every profile lookup. Clamps: damage, health, speed >= 1; defense >= 0; initiative 0..5.
- **Rationale**: profiles are shared by both sides, so the change must live on the stack.
- **Watch**: settlement's "health before the battle" must use the side's changed health.
- **Alternative**: a profile per stack id. Rejected: every profile lookup changes its key.

## 4. Formula fights

- **Decision**: the points passed to `fight` are level points plus worn damage and defense changes.
  The strength scale never goes below 0. Health, speed and initiative are ignored.

## 5. Movement

- **Decision**: `renewMovement` gets `movementPerTurn + change` (at least 1). Equipping does not
  touch `movementRemaining`.
- **Rationale**: no extra steps from passing boots around. The fixed retreat movement is unchanged.

## 6. Map generation

- **Decision**: `balance.map.artifacts = { perStartZone: 2, perNeutralZone: 4, campPercent: 50 }`
  replaces `ZoneContents.items`. A content spec holds only the type; the item id is assigned when the
  object is placed, so the shared start-zone specs can be used twice. The "start zone must not hold
  items" layout check is removed. Types are drawn without repeats within a zone.
- **Rationale**: both start zones get identical artifacts by construction; neutral zones are drawn
  independently, as their other contents are.
- **Fairness check**: artifacts keep a reward value of 0. A neutral zone without its camp units still
  offers at least 37 against at most 34 in a start zone.
- **Too many artifacts**: generation already fails with an explicit error when a zone lacks tiles.

## 7. Camp artifact

- **Decision**: such a camp has an empty unit reward and an `artifactId`. When beaten, an item object
  takes its place, and the normal "enter tile" step picks it up or leaves it there.
- **Rationale**: a full inventory needs no special case.
