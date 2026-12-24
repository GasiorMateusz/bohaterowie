# Stage 11 — Final Report

**Purpose:** what the POC can do, what proves it, how to test it on two phones, and what is still open.  
**Branch:** `feat/poc-implementation`, local only. Nothing has been pushed.

## Result

The game can be played from the lobby to the result and on to the next match. All automated checks pass: 521 server tests, 214 client tests, formatting, lint, types, and the build. Two full matches were also played through the real interface with two simulated phones in Chrome. **No real phone has been used yet.**

The final review found one blocker, which is fixed: a player who was ready in the lobby and lost the network could be locked out of the match that started right after. The fix was tested against the real server, but no second reviewer has looked at it.

## Completion criteria

"Verified" means that automated tests prove the criterion. Integration tests use the real server with real network clients.

| #   | Criterion                                      | Status                                      | Main proof                                                                                                                                                  |
| --- | ---------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Third device refused                           | Verified; phone test open                   | `joining.test.ts`: "refuses a third device in the lobby and during a match"                                                                                 |
| 2   | One match on the same map                      | Verified; phone test open                   | `joining.test.ts`: "starts one match for two players who get ready together"                                                                                |
| 3   | A rejection changes nothing                    | Verified                                    | `movement.test.ts` and `town-and-exchange.test.ts`: "a rejected command changes nothing", for every type of match command                                   |
| 4   | Every step validated                           | Verified; phone test open                   | `movement.test.ts`: "a route" and "routes in the same tick"                                                                                                 |
| 5   | Update within 1 second                         | Verified on one computer; **waits for LAN** | `playing.test.ts`: "shows a hero to the opponent as soon as it comes into sight"                                                                            |
| 6   | No hidden data                                 | Verified                                    | `hidden-information.test.ts`; `commands.test.ts`: "sends nothing at all to a player who can see no change"; `stack-order.test.ts`                           |
| 7   | Consistent combat and result                   | Verified; phone test open                   | `playing.test.ts`: "reports a hero fight and a capture to both players"; `match-result.test.ts`                                                             |
| 8   | Return within 60 seconds, otherwise a draw     | Verified; phone test open                   | `resuming.test.ts`: "returns to the same seat with the complete current view" and "refuses a return after 60 seconds and ends in a draw"; `session.test.ts` |
| 9   | Exchange, recruitment, hiring, Ready validated | Verified                                    | `town-and-exchange.test.ts`; `conservation.test.ts`; `real-rules.test.ts`: "recruits only once for a repeated request"                                      |
| 10  | Fresh lobby and map after a match              | Verified; phone test open                   | `match-end.test.ts`: "opens a fresh lobby and keeps the old room for reading"; `match-engine.test.ts`                                                       |

No criterion is known to be unmet.

## Phone test

**Before you start**

- Laptop and both phones are on the same Wi-Fi network, and the phones use Chrome.
- The laptop's firewall allows incoming connections for Node.js on port 5173. G DATA has its own firewall. If a phone cannot open the page, look there first.

**Start the game** in PowerShell, from `E:\bohaterowie`:

```powershell
npm run dev:lan
```

Open the Wi-Fi address that Vite prints, such as `http://192.168.1.36:5173`, on both phones. Ignore the address marked WSL. Stop the game with Ctrl+C.

The built version works as well: `npm run build`, then `npm start`. Open the address marked "built". Its port is 8080 on this laptop, because `PORT=8080` is set for the Windows user.

| Step | Do this                                                             | You should see                                                                                 |
| ---- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1    | Open the page on both phones                                        | A lobby with two players, both "Not ready"                                                     |
| 2    | Open the page on a third device                                     | "The game is full"                                                                             |
| 3    | Press Ready on both phones                                          | The map with your own town, 20 Gold, 10 Wood, Turn 1/15                                        |
| 4    | Drag and pinch the map                                              | The map moves and zooms; the page itself does not                                              |
| 5    | Tap your hero, then a tile, then the same tile again                | First a route, then the hero walks tile by tile and uses 1 point for each                      |
| 6    | Walk onto a Gold or Wood pile                                       | The hero stops, and the amount is added at the top                                             |
| 7    | Open the town, recruit, then exchange units with a hero on the town | Gold falls and the garrison grows; after the exchange, the units are with the hero             |
| 8    | Fight a camp or a neutral group                                     | A battle report with the losses                                                                |
| 9    | Press Ready twice on both phones                                    | The next turn within a second on both, with 5 Gold and 2 Wood more                             |
| 10   | Bring the heroes near each other                                    | Each appears on the other phone within a second of coming into sight                           |
| 11   | Reload the page on one phone                                        | The same match, unchanged                                                                      |
| 12   | Switch on airplane mode for about 20 seconds                        | "Connection lost. Reconnecting…", the other phone shows "disconnected", then the match goes on |
| 13   | Capture the enemy town                                              | "Victory" on one phone; on the other, the battle report if there was a fight, then "Defeat"    |
| 14   | Return to the lobby on both phones and press Ready                  | A new match on a different map                                                                 |
| 15   | Switch on airplane mode on one phone for more than 75 seconds       | A draw on the other phone, about 60 to 70 seconds after the loss                               |

## Known problems

The complete list is the todo list in [10_implementation_progress.md](10_implementation_progress.md). By decision of the project owner, only blockers were fixed. You may meet these during the phone test:

- A tap can also press a button of the panel that opens under the finger.
- A stray tap can skip the match result or the next battle report.
- After a player closes or leaves the page, the opponent can still see "playing" for a while, and the 60 seconds start late. Use airplane mode for steps 12 and 15.
- A hint such as "You have ended your turn" can stay on screen in the next turn.
- "Opened elsewhere" can appear by mistake after a slow reconnect. "Continue here" brings the player back.

On the laptop itself, Chrome often waits several seconds when it uses the Wi-Fi address. `http://127.0.0.1:5173` does not have this problem. The probable cause is the traffic filter of G DATA; this is not proven, and the phones may not be affected.

Unfinished, untested work on some of the todo points is in the worktree `.tmp/client-fixes`, on the branch `fix/client-review-findings`. It started before the blocker was fixed and changes the same file, `game-client.ts`, so the two must be merged by hand.

## Differences from the plan

- **Ready needs a second press** within 4 seconds, because it cannot be taken back. The plan does not mention this.
- **Not all findings are fixed.** The plan asked for all confirmed problems; the owner limited this to blockers and left security out of the POC.
- **Hidden activity needed extra work.** Colyseus sends every client an empty update when anything changes, which would reveal the opponent's hidden moves. The server drops those updates.
- **One new development dependency on the server:** `@colyseus/sdk`, for tests with real clients. The client already used it.

Consequences of the approved rules, for you to judge in the first playtest:

- At the turn limit, unspent Gold and Wood are worth more than the units they buy, so hoarding pays off.
- An enemy town in sight shows its garrison and the units it can recruit.
- If both players are ready and the turn does not change, a hero is still moving somewhere.
- The lobby does not show which of the two players you are, because the protocol does not say it before the match. A recommended next step is to add the player's own seat.
