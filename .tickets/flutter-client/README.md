# Flutter Client Relaunch — Complete Ticket Directory

- **Goal**: Rebuild the DiceWars client as a high-performance, native cross-platform application (macOS, Windows, Linux, iOS, Android, Web) using Flutter & Dart.
- **Key Tenet**: Full offline singleplayer parity first, followed by online multiplayer integration with the existing Hono/Socket.IO backend.
- **Testing Standard**: Every Dart module must match the parity and determinism of the existing TypeScript `@dicewars/shared` test suite via headless `flutter test`.

---

> 🎨 **Visual direction:** all UI/rendering tickets follow the [Design System & Theme Spec ("Neo-Tabletop")](./DESIGN_SYSTEM.md); signature animations with code live in the [FX Cookbook](./FX_COOKBOOK.md) (incl. [mockups](./mockups/)).

## Complete Breakdown of Individual Tickets (51 Tickets)

### 📁 Phase 00: Architecture & Setup (`00-setup/`)
- [x] [**00.1: Monorepo & Directory Skeleton Setup**](./00-setup/01-monorepo-skeleton.md)
- [x] [**00.2: Pubspec & Core Dependencies**](./00-setup/02-pubspec-dependencies.md)
- [x] [**00.3: Strict Linter Rules & Analysis Options**](./00-setup/03-analysis-options-and-lints.md)
- [x] [**00.4: Monorepo Root Script Integration**](./00-setup/04-package-json-scripts.md)
- [x] [**00.5: Verification & Headless CI Smoke Test**](./00-setup/05-headless-smoke-test.md)

### 📁 Phase 01: Core Game Engine & Models (`01-core-engine/`)
- [x] [**01.1: Seeded Random & Math Helpers**](./01-core-engine/01-seeded-random-and-math.md)
- [x] [**01.2: Core Domain Models & Constants**](./01-core-engine/02-core-domain-models-and-constants.md)
- [x] [**01.3: Grids, Coordinates & Graph Utilities**](./01-core-engine/03-grids-coordinates-and-graph-utils.md)
- [x] [**01.4: Map Generation & Map Shapes**](./01-core-engine/04-map-shapes-and-generator.md)
- [x] [**01.5: Dice Battle Resolution & Probabilities**](./01-core-engine/05-dice-battle-resolution.md)
- [x] [**01.6: Game Rules & Turn Cycle Engine**](./01-core-engine/06-game-rules-and-turn-cycle.md)
- [x] [**01.7: Engine Parity & Determinism Test Suite**](./01-core-engine/07-engine-parity-test-suite.md)

### 📁 Phase 02: AI Personalities & Tactical Systems (`02-ai-and-tactics/`)
- [x] [**02.1: 6 AI Personalities & Tuning Weights**](./02-ai-and-tactics/01-ai-personalities-and-weights.md)
- [x] [**02.2: AI Decision Engine & Move Planner**](./02-ai-and-tactics/02-ai-decision-engine.md)
- [x] [**02.3: Tactical Power-Ups Lifecycle**](./02-ai-and-tactics/03-tactical-power-ups.md)
- [x] [**02.4: Fog of War Masking & Visibility**](./02-ai-and-tactics/04-fog-of-war-masking.md)
- [x] [**02.5: Diplomatic Alliances & Negotiation**](./02-ai-and-tactics/05-diplomatic-alliances.md)
- [x] [**02.6: Game State Snapshot & Undo System**](./02-ai-and-tactics/06-snapshot-undo-system.md)
- [x] [**02.7: Headless AI Simulation & Fuzzing Test Suite**](./02-ai-and-tactics/07-ai-simulation-fuzzing.md)

### 📁 Phase 03: Game Controllers & Reactive State (`03-controllers/`)
- [x] [**03.1: Abstract GameController Interface & Event Contracts**](./03-controllers/01-game-controller-interface.md)
- [x] [**03.2: LocalGameController Implementation**](./03-controllers/02-local-game-controller.md)
- [x] [**03.3: LocalAITurnRunner Async Execution**](./03-controllers/03-local-ai-turn-runner.md)
- [x] [**03.4: Riverpod State Management Providers**](./03-controllers/04-riverpod-state-providers.md)
- [x] [**03.5: Controller Parity & Flow Unit Tests**](./03-controllers/05-controller-tests.md)
- [x] [**03.6: Match Timeline Recorder**](./03-controllers/06-match-timeline-recorder.md)

### 📁 Phase 04: Map Rendering & Hit Testing (`04-map-rendering/`)
- [x] [**04.1: Polygon Geometry & Path Builder**](./04-map-rendering/01-polygon-path-builder.md)
- [x] [**04.2: Viewport Geometry & Auto-Fit Scaling**](./04-map-rendering/02-viewport-and-autofit.md)
- [x] [**04.3: Layered Map Painter (Physical Tiles)**](./04-map-rendering/03-layered-map-painter.md)
- [x] [**04.4: Ceramic Dice Stack & Power-Up Painter**](./04-map-rendering/04-dice-stack-painter.md)
- [x] [**04.5: Pointer, Touch Hit-Testing & Tactical Previews**](./04-map-rendering/05-pointer-hit-testing.md)
- [x] [**04.6: MapWidget Integration & Widget Tests**](./04-map-rendering/06-map-widget-tests.md)

### 📁 Phase 05: Singleplayer UI & Screens (`05-singleplayer-ui/`)
- [x] [**05.1: App Theme & Design System**](./05-singleplayer-ui/01-app-theme-and-design-system.md)
- [x] [**05.2: Main Menu Screen & Rules Dialog**](./05-singleplayer-ui/02-menu-screen-and-rules.md)
- [x] [**05.3: Match Setup Screen & Configurator**](./05-singleplayer-ui/03-setup-screen.md)
- [x] [**05.4: In-Game Screen & Floating Glass HUD**](./05-singleplayer-ui/04-game-screen-and-hud.md)
- [x] [**05.5: Battle Stage (Dice Duel Presentation)**](./05-singleplayer-ui/05-battle-dialog-modal.md)
- [x] [**05.6: Game Over Screen — Cinematic End Card**](./05-singleplayer-ui/06-game-over-screen.md)
- [x] [**05.7: Singleplayer Screen Navigation & Flow Widget Tests**](./05-singleplayer-ui/07-screen-flow-tests.md)

### 📁 Phase 06: Audio, Battle Animations & Juice (`06-audio-and-juice/`)
- [x] [**06.1: Sound Effects Service & Asset Management**](./06-audio-and-juice/01-sound-effects-service.md)
- [x] [**06.2: Ceramic Dice Tumbling Sequence**](./06-audio-and-juice/02-dice-roll-animation.md)
- [x] [**06.3: Screen Impact, Conquest & Board Juice**](./06-audio-and-juice/03-screen-shake-and-pulse.md)
- [x] [**06.4: Mobile Tactile Haptic Feedback**](./06-audio-and-juice/04-mobile-haptics.md)
- [x] [**06.5: Audio Mocks & Animation Headless Tests**](./06-audio-and-juice/05-audio-mocks-and-tests.md)
- [x] [**06.6: Juice Choreographer (Audio · Visual · Haptic Sync)**](./06-audio-and-juice/06-juice-choreographer.md)
- [x] [**06.7: Fragment Shaders — Fog of War & Slate Board**](./06-audio-and-juice/07-fog-and-board-shaders.md)

### 📁 Phase 07: Multiplayer Socket.IO Client (`07-multiplayer/`)
- [ ] [**07.1: Authentication & Session Client**](./07-multiplayer/01-auth-client.md)
- [ ] [**07.2: Real-time Lobby Client**](./07-multiplayer/02-lobby-client.md)
- [ ] [**07.3: Game Socket Service & Wire Deserializer**](./07-multiplayer/03-game-socket-service.md)
- [ ] [**07.4: OnlineGameController Implementation**](./07-multiplayer/04-online-game-controller.md)
- [ ] [**07.5: Multiplayer Screens & Real-Time Chat**](./07-multiplayer/05-multiplayer-screens-and-chat.md)
- [ ] [**07.6: Network & Online Flow Integration Tests**](./07-multiplayer/06-network-integration-tests.md)

---

## Execution Milestones

1. **Milestone 1: Project Skeleton & Headless Verification** (Phase 00)
2. **Milestone 2: Deterministic Pure Dart Engine** (Phase 01)
3. **Milestone 3: AI Personalities & Advanced Systems** (Phase 02)
4. **Milestone 4: Game Controllers & Async Pacing** (Phase 03)
5. **Milestone 5: CustomPainter Vector Board & Hit-Testing** (Phase 04)
6. **Milestone 6: Tactile Singleplayer UI & Screens** (Phase 05)
7. **Milestone 7: Audio, Animations & Juice** (Phase 06)
8. **Milestone 8: Multiplayer Socket Integration** (Phase 07)
