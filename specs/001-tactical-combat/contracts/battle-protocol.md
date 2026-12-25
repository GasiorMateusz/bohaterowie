# Battle Protocol Contract

Client-to-server commands and server-to-client battle views. The types go in `packages/shared/src/protocol` (contract only, no rules). The server validates all input. Any rejection returns the existing error shape and changes nothing.

## Client → server

### `battle.act`

Sent by a player for one of their actable stacks during an active battle.

```ts
type BattleCommand = {
  type: 'battle.act'
  battleId: string
  stackId: string
  action: BattleAction
}

type BattleAction =
  | { kind: 'move'; path: Coord[] }
  | { kind: 'attack'; targetStackId: string; path: Coord[] }
  | { kind: 'shoot'; targetStackId: string }
  | { kind: 'wait' }
  | { kind: 'defend' }
  | { kind: 'retreat' }
```

- `path` starts with the first step, not the current position, matching `hero.move`.
- `attack` with an empty `path` means the target is already adjacent.
- `Coord` is axial `{ x: q, y: r }`.
- `expectedViewVersion` and `requestId` from the existing client envelope are required, as for other commands. A repeated `requestId` does not apply twice (spec edge case).

**Rejections** (examples, all change nothing):

- The battle is not active or the battle id is unknown.
- The stack is not the viewer's, is not actable at the current level, or has already acted.
- A path step is blocked, leaves the battlefield, or exceeds speed.
- A target is out of range or not adjacent to the path end.
- A ranged stack tries to move and shoot in one activation.
- `retreat` uses one activation of a stack of either side. The battle ends at once: the other side wins with reason `retreat`, and the retreating side loses all its units. A hero that retreats is defeated as in any defeat. A hero that stands in a town cannot retreat, on either side. A town garrison cannot retreat.

## Server → client

### Battle view (per participant)

Part of the existing per-player projection. Sent only to the two participants of the battle.

```ts
interface BattleView {
  battleId: string
  round: number
  level: number // 0..5, current initiative level
  status: 'active' | 'won' | 'draw'
  viewerSide: 'attacker' | 'defender'
  battlefield: {
    size: number
    impassable: Coord[] // axial coordinates
  }
  stacks: BattleStackView[]
  canAct: string[] // stack ids the viewer may command now
  pendingOpponentStackIds: string[] // opponent stacks that have not acted this round
  legal: Record<string, { moves: Coord[]; targets: string[] }>
  // legal entries exist only for stack ids in canAct
  result?: {
    winner: 'attacker' | 'defender' | null
    reason: 'annihilation' | 'roundLimit' | 'retreat'
  }
}

interface BattleStackView {
  id: string
  side: 'attacker' | 'defender'
  unitTypeId: string
  count: number
  health: number
  position: Coord
  hasActed: boolean
  isDefending: boolean
}
```

- `legal` is computed by the server for the viewer's actable stacks, so the client never decides legality. Moves are reachable hexes within speed. Targets are enemy stack ids that the stack can attack or shoot this activation.
- Opponent stack counts are in `stacks` because both participants see the battlefield (FR-022). Nothing else about the opponent appears.
- `result` is set when `status` is `won` or `draw`.

### Outcome message

When a battle ends, each participant receives a message with the winner and the losses for their side (FR-025). The opponent's losses are shown only if the existing vision rules allow them; a battle always shows the whole battlefield, so the losses of both participants are shown at the battle's end.

```ts
interface BattleEndedMessage {
  type: 'battle.ended'
  battleId: string
  winner: 'attacker' | 'defender' | null
  reason: 'annihilation' | 'roundLimit' | 'retreat'
  ownLosses: { unitTypeId: string; count: number }[]
  enemyLosses: { unitTypeId: string; count: number }[]
}
```

### Dropped attack message

A queued attack that cannot start when the running battle ends is dropped. Only the player who queued it receives this message.

```ts
interface BattleDroppedMessage {
  type: 'battle.dropped'
  reason:
    'attackerGone' | 'targetGone' | 'targetEmpty' | 'notAdjacent' | 'noLayout'
}
```

## Compatibility

- Hero-vs-hero and hero-vs-garrison fights no longer emit `combat.resolved` for players. Neutral fights still emit it.
- A contract change updates the client, the server, and the tests together (constitution II).
