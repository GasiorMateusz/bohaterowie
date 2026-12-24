# Bohaterowie — POC

An npm monorepo for a mobile turn-based strategy game POC: an authoritative Node.js/Express/Colyseus server, a Vite/Phaser 3 client, and shared TypeScript contracts.

## Requirements

- Node.js 22.18 or newer (a supported LTS release is recommended) and npm.
- Phones and laptop on the same Wi-Fi network or hotspot.

## Install and Run on a LAN

In PowerShell, from `E:\bohaterowie`:

```powershell
npm install --cache E:\.npm-cache
npm run dev:lan
```

Project dependencies are installed in `E:\bohaterowie\node_modules`, and the npm cache is stored in `E:\.npm-cache`. The server prints the laptop's detected IPv4 addresses; Vite also displays addresses available on the network. Open `http://<laptop-address>:5173` on the phone. Allow incoming LAN connections through the firewall.

The default configuration uses server port `3000` and Vite port `5173`. Override them with the `PORT`, `HOST`, and optional `VITE_SERVER_TARGET` environment variables. See `.env.example` for local values; copy it to `.env` if you want to change them.

## Scripts

| Command           | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `npm run dev:lan` | Starts the server and Vite in parallel.                   |
| `npm run check`   | Runs ESLint, type checking, and Vitest.                   |
| `npm run build`   | Builds the client and compiles the server.                |
| `npm start`       | Starts the built server; Express serves the built client. |

`GET /health` returns the server status. The Colyseus `game` room is configured for up to two clients. The current client displays a Phaser start screen; game mechanics and the lobby flow will be added in later iterations.

## Structure

- `apps/server` — HTTP/Colyseus transport, configuration, and domain modules.
- `apps/client` — Phaser bootstrap, client features, and network adapter.
- `packages/shared` — contracts and protocol types.
- `docs` — requirements, architecture, implementation plan, and tooling.
- `AGENTS.md` — architecture and AI agent instructions.
