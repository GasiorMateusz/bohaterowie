# Quickstart: Zone-Based Map Generation

**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Contract**: [contracts/route-preview.md](contracts/route-preview.md)

Use this guide to check the feature end to end. Commands are run from the repository root.

## Prerequisites

- Node.js >= 22.18
- Dependencies installed: `npm install`

## 1. Automated checks

```bash
npm run check
npm run build
```

Expected: all pass. The generation tests include a seeded batch that generates maps and checks FR-003 to FR-008 (SC-001, SC-002) and reports the share of seeds that succeed within the limit (SC-003).

## 2. Map generation only

Run the world generation tests for the feature:

```bash
npm test --workspace=@heroes/server -- generation
```

Expected:

- Two maps from different seeds differ in zone borders, passage positions, and object positions (US1 AC 3).
- The same seed and configuration give identical maps (US1 AC 4).
- Every passage guard is stronger than every start-zone guard (US2 AC 4).

## 3. Movement and route preview

```bash
npm test --workspace=@heroes/server -- movement route
```

Expected:

- A step into a cost-2 tile spends 2 points, diagonal included (US4 AC 1).
- A hero with 1 point cannot enter a cost-2 tile and keeps the point (US4 AC 2).
- The preview returns the shortest route over known tiles, stopping before a visible neutral group, and its total cost (US4 AC 3).

## 4. Start the match locally

```bash
npm run dev:lan
```

Open the client on two devices (or two browser tabs) on the same LAN, join, and mark both players ready.

Expected:

- The match starts within 1 second (SC-004).
- Tiles of different biomes look different once discovered (US5 AC 1).
- Choosing a distant discovered tile shows a route and its cost before confirmation; the hero spends exactly that many points (SC-007).

## 5. Configuration change

1. Change a zone size or a guard range in the server balance config.
2. Restart the server.
3. Start a match and confirm the new values are used (US5 AC 2).

Then set an impossible value (for example a map size of 19). Expected: the server refuses to start and names the problem (US5 AC 3).

## 6. Playtest checks (manual)

- A first passage can be broken between turns 2 and 6 (SC-005).
- Guard strengths and biome costs are tuned from these results; they are proposals in the spec.
