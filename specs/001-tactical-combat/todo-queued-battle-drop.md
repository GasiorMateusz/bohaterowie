# Todo: tell the players when a queued battle is dropped

**Status:** resolved 2026-12-25. The owner asked for the fix. Option 1 is implemented: the attacking player receives `battle.dropped` with a reason, and `isStillValid` (now `dropReason` in `battle-queue.ts`) checks that the target has units.

## Problem

When a battle ends, the next waiting attack starts from `startNextBattle` in `apps/server/src/application/battle/battle-queue.ts`. If the waiting attack is no longer valid, or `startBattle` refuses it (for example, no obstacle layout fits), the entry is skipped silently. The attacking hero just stops, and neither player is told why.

Two related gaps:

- `isStillValid` checks that the attacker is active and on the board, and that the target is still on the board. Its doc comment also says it checks that the target still has units. It does not, so an attack on a target whose army is gone is not dropped.
- A refused `startBattle` is treated the same way as an invalid attack, so the failure to find a layout is also silent.

## Why it matters

A player who queued an attack cannot tell whether it is still coming, or why it vanished. This is the same gap as a refused command that gives no reason.

## Options

1. **Send a private message** to the attacking player, such as `battle.dropped` with a reason (target gone, attacker gone, no layout). This adds a message to the protocol, so it needs owner confirmation. The test client must record the new message type too.
2. **Show a notice on the client only.** This is not enough: the client cannot know about the drop unless the server says so.

## Acceptance criteria

- A queued attack that is dropped sends its attacker a message with the reason.
- A queued attack whose target has no units left is dropped, and the attacker is told.
- A refused layout is reported with its reason; the match state is unchanged.
- `isStillValid` matches its doc comment, or the comment is corrected.
- Tests cover each reason, next to `battle-queue.ts`.

## Decision needed

Confirm option 1 (a new protocol message) before implementation.
