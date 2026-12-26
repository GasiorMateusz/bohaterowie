# Bohaterowie — POC

An npm monorepo for a mobile turn-based strategy game POC: an authoritative Node.js/Express/Colyseus server, a Vite/Phaser 3 client, and shared TypeScript contracts.

## Requirements

- Node.js 22.18 or newer (a supported LTS release is recommended) and npm.
- Phones and laptop on the same Wi-Fi network or hotspot.

## Install and Run on a LAN

In PowerShell, from `E:\bohaterowie`:

```powershell
npm ci --cache E:\.npm-cache
npm run dev:lan
```

Project dependencies are installed in `E:\bohaterowie\node_modules`, and the npm cache is stored in `E:\.npm-cache`. The server prints an address for each of the laptop's networks. Open the one that belongs to the Wi-Fi network, `http://<laptop-address>:5173`, on both phones. Addresses of virtual adapters (WSL, VPN) do not work from a phone. Allow incoming LAN connections through the firewall.

To play the built version instead, run `npm run build` and `npm start`. Everything then comes from the server port, at the address that the server prints as "built".

The default configuration uses server port `3000` and Vite port `5173`. A `PORT` variable that is already set in the system takes effect as well. Override them with the `PORT`, `HOST`, and optional `VITE_SERVER_TARGET` environment variables. See `.env.example` for local values; copy it to `.env` if you want to change them.

## Scripts

| Command           | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `npm run dev:lan` | Starts the server and Vite in parallel.                   |
| `npm run check`   | Checks formatting, ESLint, types, and runs all tests.     |
| `npm run build`   | Builds the client and compiles the server.                |
| `npm start`       | Starts the built server; Express serves the built client. |

`GET /health` returns the server status.

## How to Play

1. Both players open the address and press **Ready**. A third device is told that the game is full. Before that, either player can open the **Settings** tab and change the turn limit, map size and other map and game values; both see the change and have to press **Ready** again.
2. Tap a hero, then a tile to see the route, and the same tile again to go. Drag to move the map; pinch to zoom.
3. Walk onto piles and items to collect them, and onto camps, neutral groups, and enemies to fight. Battles are resolved at once.
4. Your town starts without unit buildings. In its **Recruitment** tab, build one to recruit that unit, upgrade it for more each week, or build the **Townhall** for more daily Gold; one purchase a day. Also hire the second hero there. Units move between a hero on the town and the garrison, or between two heroes on neighbouring tiles, with **Exchange**.
5. Press **Ready**, and again to confirm, to end your turn. The next turn starts when both players are ready and no hero is moving.

Capture the enemy town to win. After the turn limit (15 by default), the higher sum of Gold, Wood, and units wins. A player who loses the connection has 60 seconds to return to the same match; otherwise it is a draw. Matches live in the server's memory, so restarting the server ends them.

To try it with two players on one computer, use two browser profiles or a private window for one of them. Rules and balance are in section 1 of `docs/08_execution_plan.md`, and the state of the work is in `docs/10_implementation_progress.md`.

## Structure

- `apps/server` — HTTP/Colyseus transport, configuration, and domain modules.
- `apps/client` — Phaser map, HTML interface, view state, and network adapter.
- `packages/shared` — contracts and protocol types.
- `docs` — requirements, architecture, implementation plan, and tooling.
- `AGENTS.md` — architecture and AI agent instructions.
