# Flutter Client Relaunch — Phase Overview

- **Goal**: Rebuild the DiceWars client as a high-performance, native cross-platform application (macOS, Windows, Linux, iOS, Android, Web) using Flutter & Dart.
- **Key Tenet**: Full offline singleplayer parity first, followed by online multiplayer integration with the existing Hono/Socket.IO backend.
- **Testing Standard**: Every Dart module must match the parity and determinism of the existing TypeScript `@dicewars/shared` test suite via headless `flutter test`.

---

## Tickets & Detailed Subtasks Roadmap

| Ticket | Scope & Subtasks | Priority | Status |
|---|---|---|---|
| [**00 - Project Setup & Architecture**](./00-architecture-and-project-setup.md) | **00.1** Monorepo & Directory Skeleton<br>**00.2** Dependencies (`pubspec.yaml`)<br>**00.3** Linter Rules (`analysis_options.yaml`)<br>**00.4** Monorepo Root Script Integration<br>**00.5** Verification & Headless CI Smoke Test | 🔴 Critical | Pending |
| [**01 - Port Core Engine & Models**](./01-dart-core-engine-port.md) | **01.1** Seeded Random & Math Helpers<br>**01.2** Core Domain Models & Constants<br>**01.3** Grids, Coordinates & Graph Utilities<br>**01.4** Map Generation & 5 Map Shapes<br>**01.5** Dice Battle Resolution & Probabilities<br>**01.6** Game Rules & Turn Cycle (LCC reinforcement)<br>**01.7** Unit & Parity Test Suite | 🔴 Critical | Pending |
| [**02 - AI Personalities & Tactical Systems**](./02-dart-ai-and-tactics-port.md) | **02.1** 6 AI Personalities & Tuning Weights<br>**02.2** AI Decision Engine & Move Planner<br>**02.3** Tactical Power-Ups Lifecycle (Shield, Charge, Fortify, Reinforce)<br>**02.4** Fog of War Masking & Visibility<br>**02.5** Diplomatic Alliances & Negotiation<br>**02.6** Game State Snapshot & Undo System<br>**02.7** Headless 100-Match Simulation Fuzzing | 🔴 Critical | Pending |
| [**03 - Game Controllers & Reactive State**](./03-game-controllers-and-state-management.md) | **03.1** Abstract `GameController` Interface & Event Contracts<br>**03.2** `LocalGameController` Implementation<br>**03.3** `LocalAITurnRunner` (Async pacing 1x/2x/instant)<br>**03.4** Riverpod State Management Providers<br>**03.5** Controller Unit & Flow Tests | 🔴 Critical | Pending |
| [**04 - Map Rendering & Hit Testing**](./04-map-rendering-custom-painter.md) | **04.1** Polygon Geometry & Path Builder (Square & Hex)<br>**04.2** Viewport Geometry & Auto-Fit Scaling<br>**04.3** Layered Map Painter (Fills, borders, highlights, fog)<br>**04.4** Stacked Dice & Power-Up Painter<br>**04.5** Pointer & Touch Hit-Testing (Raycasting/containment)<br>**04.6** Widget Integration & Render Tests | 🔴 Critical | Pending |
| [**05 - Singleplayer UI & Screens**](./05-singleplayer-ui-and-screens.md) | **05.1** Design System & Theme (`AppTheme`)<br>**05.2** Main Menu Screen (`MenuScreen`)<br>**05.3** Setup Screen (`SetupScreen`: players, AI profiles, shapes)<br>**05.4** In-Game Screen & HUD Overlay (`GameScreen`)<br>**05.5** Battle Dialog Overlay (`BattleDialog`)<br>**05.6** Game Over Screen (`GameOverScreen`)<br>**05.7** Screen Flow & Widget Tests | 🟡 High | Pending |
| [**06 - Audio, Battle Animations & Juice**](./06-audio-and-game-feel.md) | **06.1** Sound Effects Engine & Asset Management<br>**06.2** Animated Dice Tumbling in Battle Dialog<br>**06.3** Screen Shake & Conquest Visual Pulse<br>**06.4** Mobile Haptic Feedback<br>**06.5** Audio Mocks & Unit Tests | 🟢 Normal | Pending |
| [**07 - Multiplayer Socket.IO Client**](./07-multiplayer-socket-client.md) | **07.1** Auth & Session Client (JWT + Guest)<br>**07.2** Real-time Lobby Client (`/lobby` namespace)<br>**07.3** Game Socket Service (`/game` namespace)<br>**07.4** `OnlineGameController` Implementation<br>**07.5** Online UI (Login, Lobby, Waiting Room, Chat)<br>**07.6** Network & Integration Tests | 🟡 High | Pending |

---

## Execution Strategy

1. **Phase A: Engine & Headless Verification** (Tickets 00, 01, 02)
   - Verify pure logic and determinism first via automated terminal tests before writing any UI widgets.
2. **Phase B: Controller & Canvas Core** (Tickets 03, 04)
   - Connect the game loop to the reactive CustomPainter map board.
3. **Phase C: Singleplayer Polish & Delight** (Tickets 05, 06)
   - Build out the tactile UI, menus, battle modals, audio, and animations.
4. **Phase D: Online Multiplayer Parity** (Ticket 07)
   - Hook up Socket.IO, auth, waiting rooms, and real-time chat.
