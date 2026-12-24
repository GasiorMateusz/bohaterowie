# POC Tech Stack: Mobile Turn-Based Strategy Game (_Heroes III_ Style, LAN)

This document outlines the recommended set of tools, libraries, and configuration for **POC Stage 1**, optimized for quick startup on a laptop, testing on **2 Android phones** over a local network (HTTP / WebSockets), and supporting simultaneous turns with game resumption.

## 1. Choice Summary

| Layer                          | Recommended Choice                  | Alternative for POC          | Reason for Choice                                                         |
| :----------------------------- | :---------------------------------- | :--------------------------- | :------------------------------------------------------------------------ |
| **Runtime / Language**         | **Node.js (LTS) + TypeScript**      | Bun + TypeScript             | Single language for client and server, shared state and command types     |
| **HTTP Server / Static Files** | **Express**                         | Fastify                      | Simple serving of frontend files over HTTP without an extra reverse proxy |
| **Multiplayer / State**        | **REST + WebSocket + custom lobby** | Colyseus                     | Minimal fixed lobby and state sync for a two-player POC                   |
| **2D Engine / Rendering**      | **Phaser 3**                        | PixiJS / HTML5 Canvas        | Built-in camera handling (pan/zoom), touch input, and scenes              |
| **Mobile UI (Portrait)**       | **HTML/CSS (Flex/Grid) overlay**    | In-engine UI                 | Quick `+`/`-` buttons, hero/city bottom bar, lobby                        |
| **POC Persistence**            | **In-memory RAM**                   | SQLite (optional in Stage 2) | Zero configuration overhead; server restart creates a new lobby           |

## 2. Backend (Laptop — Authoritative Server)

- **Node.js + TypeScript** (`tsx` or `tsc` for running in dev mode).

- **Express + WebSocket Server:**
  - One lobby with two seats and fixed match lifecycle.
  - Reconnecting to the active match only while the server process remains running.
  - Storing authoritative state in memory (map, 2 cities + garrisons, heroes with separate armies, resources, turn/week counters).

- **Server-side Domain Modules:**
  - **Map Generator:** random tiles, obstacles, 2 starting cities, resources (2 types), camps, items, neutral monsters.
  - **Pathfinding & Movement:** route calculation, step-by-step tick (e.g., 150–250 ms/tile), interruption on obstacles/objects/collisions.
  - **Fog of War Filter:** per-player explored terrain mask (permanent) and enemy visibility strictly within sight range.
  - **Auto-resolve & Economy:** simplest auto-resolve, `+`/`-` exchange (hero–hero, hero–garrison), daily resource income, weekly unit growth, end-game conditions.

## 3. Frontend (Android — Chrome over LAN/HTTP)

- **TypeScript + Vite** (fast build and preview).

- **Phaser 3:**
  - Touch **pan/drag** gestures across the map (without auto-centering on the hero).
  - **Two-step controls:** 1st tap = path preview, 2nd tap = send move command to the server.
  - Selecting a hero/city directly on the map or from the bottom bar.

- **UI Layer (Portrait):**
  - Minimal lobby on start.
  - Bottom bar: 2 heroes + city + "Ready" button.
  - Unit/item exchange modal (`+` / `-`).

- **Client-side Reconnection:**
  - Reopen the WebSocket and request the current filtered state snapshot after a temporary disconnect.

## 4. Networking, Testing on 2 Androids, and Dev Tools

- **Connection:** both phones and the laptop on the same Wi-Fi network (or laptop hotspot), traffic over **HTTP + WS** on the server port (e.g., `http://<LAPTOP_IP>:2567`).

- **Verification and Quality:**
  - **ESLint + TypeScript strict** (consistency of client ↔ server message contracts).
  - **Vitest** (unit tests for pathfinding, movement interruption, Fog of War, and end-game conditions).

## 5. Deliberately Excluded from POC Stage 1

- Databases (PostgreSQL/Redis) and user accounts.
- HTTPS / local certificates (unless Chrome blocks a specific API — plain HTTP over LAN is sufficient to start).
- Native APK/AAB builds, Google Play, TestFlight.
- Advanced shaders, 3D animations, and audio systems.
