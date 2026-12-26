# Quickstart: validating Town Buildings

## Automated

```powershell
npm run check
```

```powershell
npm run build
```

## Manual, two players

```powershell
npm run dev:lan
```

Open the printed LAN address in two browser tabs or two phones, in portrait, and start a match.

| Step                              | Expected                                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Open your town, Recruitment tab   | Townhall first; every unit shows 0 available, +0 per week, and a Build button with price and effect   |
| Tap Build on Militia, then Cancel | Nothing changes                                                                                       |
| Build Militia, Confirm            | 6 Gold and 3 Wood paid; 4 militia available, +8 per week; every Build button is unavailable for today |
| Recruit, end the turn             | Recruiting works as before; building is possible again                                                |
| Build Townhall, end the turn      | Gold +6, Wood +2 on the new day                                                                       |
| Reach turn 6                      | Militia pool grows by 8, capped at 16                                                                 |
| Upgrade Militia                   | +12 per week; available count unchanged                                                               |
| Other player, town out of sight   | Learns nothing                                                                                        |

Count the taps from the map to a bought building: at most 5 (SC-001).
