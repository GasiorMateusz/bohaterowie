# Quickstart: Tactical Hex Combat Between Players

How to run and validate the feature. The design is in [plan.md](plan.md), [data-model.md](data-model.md) and [contracts/battle-protocol.md](contracts/battle-protocol.md).

## Prerequisites

- Node.js >= 22.18 and npm.
- Two browsers or phones on the same LAN (for the manual check).

## Setup

```bash
npm install
```

## Automated checks

Run the domain tests first, then the full gate:

```bash
npm test --workspace=@heroes/server     # domain and application unit tests
npm run check                           # format, lint, typecheck, tests
npm run build                           # required once config or bundling changes
```

Expected: all tests pass. Battle domain tests use a seeded random source, so the same seed gives the same battlefield and damage.

## Configuration check

1. Change one battle value in the balance configuration (for example the archer `speed`).
2. Start the server: `npm run dev:server`.
3. Start a battle and confirm the new value is used.
4. Set an invalid value (for example a negative speed). The server must refuse to start and name the field.

## Manual two-client validation (LAN)

1. Start both servers: `npm run dev:lan`.
2. Open the client on two devices in portrait orientation.
3. Move one hero onto the other hero. Both clients must show the same 8 × 8 battlefield with impassable hexes and no automatic result.
4. Check the initiative order: the knight (initiative 4) acts before the militia (initiative 1) in the same round.
5. Move a melee stack next to an enemy with a path within its speed; confirm the attack happens at the end of the move.
6. Shoot with an archer from within range; confirm an out-of-range shot is rejected and nothing changes.
7. Use Wait and Defend; confirm Defend's +1 defense ends on the stack's next activation.
8. Refresh one client mid-battle; confirm it returns to the same round, level and stack states within 60 seconds.
9. Play until one side has no units. Both clients show the winner and losses, and survivors return to the world map.

## Known gaps

- Unit battle values are proposals (see plan.md, open decision 1). Playtests may change them through configuration only.
