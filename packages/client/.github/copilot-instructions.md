# Copilot Instructions — @dicewars/client

## Package Purpose
The face of DiceWars: a three.js world with a DOM interface on top. It sends player intents to the server via WebSocket and renders the game state received from the server. Also supports fully local games (no server needed).

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| **three.js** | The world on the canvas (WebGL 2) |
| **DOM + CSS** | The interface, own kit |
| **Web Audio** | Music, ambience, effects, all synthesised |
| **Vite** | Build tool + dev server |
| **Socket.IO Client** | WebSocket communication |
| **@dicewars/shared** | Game types + read-only validation |

## CRITICAL RULES

1. **NEVER call game-mutating functions directly in online mode** — No `executeAttack()`, `endTurn()`, `formAlliance()`, etc. Send intents via `SocketClient` instead.
2. **Read-only validation is OK** — `canAttackFrom()`, `isValidAttack()`, `getValidTargets()`, `estimateWinProbability()` can be called locally for UI feedback.
3. **Online game state comes from the server** — Listen for `game:stateUpdate` events. The local `GameState` is a mirror of server state.
4. **Local games execute logic directly** — `LocalGameController` and `OnlineGameController` implement the same interface; the match screen does not care which one it has.
5. **World and interface only show** — they read `GameState`. No game decisions there.
6. **Socket listeners must be cleaned up** — Remove listeners in `leave()` of a screen, so no handler survives it.

## Structure

```
src/
├── main.ts        ← Entry point (storage, WebGL check, App)
├── version.ts     ← Version display (auto-updated by release script)
├── app/           ← App, routes, settings, session, createLocalMatch
├── controllers/   ← Local and online game, one interface
├── network/       ← Socket.IO and REST clients
├── ui/            ← kit (parts), screens (pages), hud (match)
├── world/         ← Everything on the canvas; contract.ts is its border
├── audio/         ← Everything that sounds
└── dev/           ← Test benches, development only
```

## Online vs Local

| Feature | Local | Online |
|---------|-------|--------|
| Speed | normal / fast / instant | normal only |
| Undo | available | disabled |
| Spectator | all-AI games | not available |
| AI personality | Player chooses | Random (server-side) |
| Game logic | Executed directly | Server-authoritative |

## Graphics

All visuals and sounds are programmatic — no asset files. Read [`DESIGN.md`](../DESIGN.md) first: layers, picture pipeline, look, budget, test bench.

## Commands

```bash
npm run dev         # Vite dev server on :3000 (proxies /api + /socket.io to :3001)
npm run build       # Production build
npm run typecheck   # Type-check only
npm run preview     # Preview production build
```

## When Making Changes

- Import game types from `@dicewars/shared` (consolidated import)
- Run `npm run typecheck` after changes
- Test visually in browser (`npm run dev`)
- Keep imports from `@dicewars/shared` on a single consolidated line per file
- When adding socket listeners, ensure cleanup in `leave()`
