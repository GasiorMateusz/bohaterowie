# Contract: Route Preview

**Status**: Proposed addition to `packages/shared` (owner agreed in the spec's Clarifications and Assumptions).

## Client to server: command

Added to `ClientCommand` in `packages/shared/src/protocol/client-to-server/commands.ts`:

```text
{ type: 'hero.previewRoute'; heroId: HeroId; target: Coord }
```

- Sent in the same envelope as other commands (`requestId`, `expectedViewVersion`).
- Does not change game state.
- `target` must be a discovered tile; otherwise the server rejects it with the existing `GameError` shape.

## Server to client: response

Added to `ServerMessage` in `packages/shared/src/protocol/server-to-client/messages.ts`:

```text
{ type: 'route.preview'; requestId: string; heroId: HeroId; target: Coord;
  path: Coord[]; totalCost: number }
```

- Sent only to the requesting player.
- `path` is the shortest route in steps over the tiles that player knows (straight where possible, avoiding known obstacles and visible neutral groups, which may only be the target); first element is the first step.
- `totalCost` is the sum of the entered-tile movement costs along `path`.
- The server never includes the seed, undiscovered tiles, zones, or guards.

## Rules

- Route cost uses only discovered tiles. Acceptance of a later `hero.move` never depends on undiscovered tiles (FR-017).
- Client displays the response; it does not compute costs (FR-016).
- Contract change must update the client (`features/map`, `network`), the server (`application/match`, transport), and tests together (constitution II).

## Tile view addition

`TileView` in `packages/shared/src/protocol/common/player-view.ts` gains:

```text
movementCost?: number   // present only for discovered tiles that are passable
```

`terrain?: string` already exists and carries the biome id for discovered tiles.
