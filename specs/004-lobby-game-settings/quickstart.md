# Quickstart: Validate the Lobby Settings

Run in the repository root. Values and messages: [data-model.md](data-model.md), [contracts/protocol.md](contracts/protocol.md).

## Automated

```powershell
npm run check
```

```powershell
npm run build
```

Tests must cover:

- Default settings give the same balance values and, for a fixed seed, the same map as before.
- Every map size 20 to 32 with obstacle share 25 and 35 produces a map.
- For the lowest and highest value of each setting, at least 99 of 100 starting seeds start a match (SC-004).
- All-low with no artifacts at 32 × 32 starts within 2 seconds (SC-005).
- A Ready with an old revision does not start the match.
- A failed generation reaches both players and leaves them in the lobby.

## Two devices

```powershell
npm run dev:lan
```

| Step                                            | Expected                                         |
| ----------------------------------------------- | ------------------------------------------------ |
| Open the lobby on two phones, open Settings     | Same values, limits and defaults on both         |
| Phone A presses Ready, phone B changes map size | A is no longer ready and sees the new size       |
| Set turn limit 25, map 28, movement 12, start   | 28 × 28 map, turn counter out of 25, 12 movement |
| Finish or surrender, return to the lobby        | The same settings are still there                |
| Press "Reset to defaults"                       | All defaults return                              |
| Restart the server                              | All defaults                                     |
