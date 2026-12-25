# 🎲 DiceWars

A browser-based territory strategy game inspired by [DiceWars](http://www.gamedesign.jp/flash/dice/dice.html) and [KDice](https://kdice.com). Conquer the map by rolling dice against your opponents!

Built as a monorepo with a **server-authoritative multiplayer backend** — three.js + TypeScript + Hono + Socket.IO. The board is a clear 2D pixel-art map, or a living 3D world at the press of a key; every picture and every sound is made by code, no asset files needed.

![Game Type](https://img.shields.io/badge/genre-strategy-blue)
![Tech](https://img.shields.io/badge/stack-three.js_+_TypeScript-green)
![Version](https://img.shields.io/badge/version-2.6.2-orange)

## ✨ Features

### Core Gameplay
- **2–6 player** territory strategy — local or online multiplayer
- **Server-authoritative** — Hono backend validates all moves, clients send intents via Socket.IO
- **Decoupled Architecture** — `LocalGameController` and `OnlineGameController` manage game loops and networking independently from everything that is seen and heard
- **6 AI personalities** — Cautious, Balanced, Aggressive, Reckless, Expansionist, Turtle
- **Seeded RNG** for deterministic, reproducible games

### Configuration
- Player count, map size (S/M/L/XL/XXL), map shapes (rectangle, diamond, ring, continent, islands)
- Square or hex grid types
- Fog of war, power-ups, alliances — all toggleable

### Tactical Features
- **Power-ups** — Shield (block attack), Charge (+2 attack), Fortify (+2 defense), Reinforce (+3 dice)
- **Fog of war** — Only see territories adjacent to your own
- **Alliances & diplomacy** — Non-aggression pacts, reputation tracking, betrayal mechanics (local and online)
- **Undo attack** (once per turn, local games only)

### Online Multiplayer
- **User accounts & guest mode** — Register/login with JWT auth or jump in as guest
- **Game lobby & waiting rooms** — Room browser, slot controls, pre-game and in-game live chat
- **AI opponents** with randomized personalities assigned server-side
- **Turn timers & disconnect grace** — Automatic AI takeover during disconnects, seamless reconnection
- **Stats & history sync** — Profile stats and match history automatically saved to server for registered accounts

### Extras
- **12 achievements** tracked across games
- **Match history** with full game replay and playback controls
- **Spectator mode** — All-AI local games and online room spectating with pause/resume
- **Two looks, one board** — a quiet 2D map with one tile per land, or (`V`) a 3D world with towers of dice, a day that passes with the match, storms, ships and whales
- **Room to breathe** — a match shows the part of the map that matters, large and clear; drag, zoom or use the small map to go elsewhere, `0` shows everything
- **Procedural audio** — a composed score that follows mood and tension, ambience and effects, all synthesised with Web Audio
- **Accessible** — every player has a sign besides a colour, reduced motion, keyboard play, separate volumes
- **Post-game stats** with territory-over-time chart

## 🎮 How to Play

1. **Configure** — Choose player count, map size/shape, and optional modes (fog of war, power-ups)
2. **Attack** — Click one of your territories (must have >1 die), then click an adjacent enemy territory
3. **Battle** — Both sides roll their dice. Higher total wins. Ties go to the defender
4. **Conquer** — If you win, you take the territory and move your dice there. If you lose, your stack drops to 1
5. **End Turn** — Press `E`/`Space` or click "END TURN". You receive bonus dice equal to your largest connected territory group
6. **Win** — Eliminate all opponents by capturing every territory!

### Power-ups & Alliances

- **Power-ups** spawn on random territories each turn (when enabled). Click a territory to activate its power-up before or during attacks
- **Alliances** can be proposed to/by AI and human players. Allied territories have a dotted edge. Breaking a pact damages your reputation

### ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Drag, wheel or pinch | Move the view, come nearer or go farther |
| `+` / `-` | Nearer / farther |
| `0` | The whole map, and back to where you were |
| `V` | Switch between map and 3D world |
| Arrow keys, `Enter` | Move over the map, choose a land or a target |
| `E` / `Space` | End turn (`Space` also skips a fight) |
| `Z` | Undo last attack |
| `Escape` | Skip the fight, deselect, leave |
| `R` | Restart game |
| `M` | Mute/unmute |
| `1` / `2` / `3` | Game speed |
| `S` | Surrender |
| `L` | Open the chronicle |
| `T` | Chat (online) |
| `H` / `?` | Show help |

### Strategy Tips

- **Attack with advantage** — More dice = better odds. 6 vs 3 is much safer than 4 vs 3
- **Keep connected** — Your bonus dice depend on your largest contiguous group
- **Don't overextend** — Attacking too aggressively leaves your territories with 1 die (easy prey)
- **Use power-ups wisely** — A well-timed Shield can save a key territory; Charge can punch through a strong defense
- **Manage alliances** — Pacts buy you safety on one front, but breaking them has consequences

## 🚀 Getting Started

### Prerequisites

- [Node.js 26+](https://nodejs.org/) (use `nvm use` if you have [nvm](https://github.com/nvm-sh/nvm))

### Install & Run

```bash
npm install
npm run dev          # Client dev server on :3000
npm run dev:server   # Backend server on :3001
```

Open [http://localhost:3000](http://localhost:3000) in your browser. For online multiplayer, both client and server must be running.

### Other Commands

```bash
npm run test         # Run shared package tests (486+ tests)
npm run test:server  # Run server tests including E2E (319+ tests)
npm run test:client  # Run client tests (780+ tests)
npm run test:all     # Run all tests (1,590+ tests)
npm run build        # Build shared + client for production
npm run typecheck    # Type-check all packages (tsc --build)
```

## 🏗️ Project Structure

This is a **monorepo** (npm workspaces) with three packages:

```
packages/
├── shared/            ← @dicewars/shared — Pure TypeScript game logic + utilities
│   └── src/game/          24 modules: Territory, Player, GameState, MapGenerator,
│                          DiceBattle, GameRules, AIPlayer, Alliance, PowerUps, FogOfWar, etc.
│
├── server/            ← @dicewars/server — Hono backend (REST + Socket.IO)
│   └── src/
│       ├── services/      GameEngine, AITurnRunner, TurnTimer, FogFilter, LobbyService, UserService, etc.
│       ├── ws/            WebSocket handlers (game, lobby, disconnect, spectator, waiting room, chat)
│       ├── routes/        REST endpoints (auth, lobby, history, stats, AI presets, spectate)
│       ├── middleware/    Auth, rate limiting, error handling, security headers
│       └── db/            SQLite + Drizzle ORM schema & migrations
│
└── client/            ← @dicewars/client — three.js world + DOM interface (see packages/client/DESIGN.md)
    └── src/
        ├── app/           Start, routes, settings, session, set-up of local matches
        ├── controllers/   GameController interface, LocalGameController, OnlineGameController
        ├── network/       SocketClient, LobbyClient, AuthClient
        ├── ui/            Interface kit, 9 screens, HUD of the match
        ├── world/         Everything on the canvas: land, dice, battles, sea, weather, camera
        └── audio/         Music, ambience and effects
```

### Architecture Philosophy

Game logic is **completely separated** from rendering and server code. Everything in `packages/shared/` is pure TypeScript with zero framework dependencies. This means:

- **Fully testable** — 1,590+ tests run without a browser
- **Easy to refactor** — Change game rules without touching rendering or server
- **Server-authoritative** — Server validates all moves using shared game logic
- **AI-friendly** — Copilot/AI tools can reason about game logic without knowing the renderer

World and interface only **show** `GameState`. No game decisions happen there.

## 📖 Game Logic Reference

See [GAME_LOGIC.md](./GAME_LOGIC.md) for detailed documentation of all game mechanics, probability tables, and AI behavior.

## 🧪 Testing

1,590+ tests across shared, server, and client packages using Vitest:

```bash
npm run test         # Shared game logic (486+ tests)
npm run test:server  # Server unit + E2E (319+ tests)
npm run test:client  # Client: controllers, networking, interface, world, audio (780+ tests)
npm run test:all     # Everything (1,590+ tests)
```

Tests use **seeded RNG** for deterministic, reproducible results. E2E tests exercise full WebSocket flows (game lifecycle, multi-client, reconnection, stress, fuzz).

## 📄 License

MIT
