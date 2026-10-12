# 03 - Game Controllers and Reactive State Architecture

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-dart-core-engine-port.md`, `02-dart-ai-and-tactics-port.md`
- **Target Directory**: `packages/client_flutter/lib/controllers/`

## Description

Design and implement the game controller abstraction layer in Dart, matching the architectural patterns established in the client rework. Provide a unified `GameController` interface so that UI screens and widgets can interact with either an offline match (`LocalGameController`) or an online match (`OnlineGameController`) interchangeably. Implement `LocalGameController` and `LocalAITurnRunner` to manage local game loops, pacing, and AI execution.

---

## Subtasks

### 03.1 Abstract `GameController` Interface & Event Contracts
- **Files**:
  - `packages/client_flutter/lib/controllers/game_controller.dart`
  - `packages/client_flutter/lib/controllers/controller_events.dart`
- [ ] Define abstract `GameController` interface:
  ```dart
  abstract class GameController {
    ValueListenable<GameState> get stateListenable;
    Stream<BattleResult> get battleStream;
    Stream<String> get toastStream;
    Stream<int> get turnTimerStream;

    void selectTerritory(int territoryId);
    void executeAttack(int fromId, int toId);
    void endTurn();
    void undo();
    void surrender();
    void proposeAlliance(int targetPlayerIndex);
    void setGameSpeed(GameSpeed speed);
    void dispose();
  }
  ```
- [ ] Define controller event payloads:
  - `BattleEvent`: attacker/defender territory IDs, dice arrays, totals, winner, conquered flag.
  - `TurnChangedEvent`: previous player, next player, turn number, reinforcement count.
  - `GameOverEvent`: winner index, final statistics.

### 03.2 `LocalGameController` Implementation
- **Files**:
  - `packages/client_flutter/lib/controllers/local_game_controller.dart`
- [ ] Implement local match orchestration:
  - Initialize match from `GameConfig` (player count, AI profiles, map shape, grid type, power-ups, fog of war).
  - Track selected territory and valid attack targets (`highlightedTerritories`).
  - Validate human player interactions (ensure it is the human's turn, source is owned with > 1 dice, target is adjacent non-ally).
  - Handle battle resolution, mutate local `GameState`, and emit battle event.
  - Handle `endTurn()`: compute LCC reinforcements, distribute dice across territories, handle surplus dice, advance turn.
  - Handle undo stack (push snapshot before each attack, restore on `undo()`).
  - Detect victory / game over conditions and stop turn loops.

### 03.3 `LocalAITurnRunner` in Dart
- **Files**:
  - `packages/client_flutter/lib/controllers/local_ai_turn_runner.dart`
  - `packages/client_flutter/test/controllers/local_ai_turn_runner_test.dart`
- [ ] Implement asynchronous turn execution for AI players:
  - Execute AI decision engine asynchronously without freezing the UI thread.
  - Support configurable pacing (`GameSpeed`):
    - `normal`: 600ms pause per attack to allow dice animations to play.
    - `fast`: 200ms quick stepping.
    - `instant`: 0ms synchronous batch execution (useful for simulation or impatient players).
  - Support pausing or aborting turn runner when match ends or user exits.

### 03.4 Riverpod State Management Providers
- **Files**:
  - `packages/client_flutter/lib/controllers/game_providers.dart`
- [ ] Define Riverpod providers for the UI tree:
  - `gameControllerProvider`: active `GameController` instance (`LocalGameController` or `OnlineGameController`).
  - `gameStateProvider`: current `GameState` slice.
  - `selectedTerritoryProvider`: currently focused territory ID (nullable).
  - `attackableTerritoriesProvider`: computed set of valid target territory IDs.
  - `activePlayerProvider`: current turn player object.
  - `gameSpeedProvider`: current replay/AI turn speed setting.

### 03.5 Controller Unit & Flow Tests
- **Files**:
  - `packages/client_flutter/test/controllers/local_game_controller_test.dart`
- [ ] Write unit tests verifying:
  - Initial setup generates valid game state and assigns active human player.
  - Human attack correctly updates dice counts and triggers battle stream.
  - Invalid moves (attacking non-adjacent, self, or allied territory) are rejected.
  - `endTurn()` calculates and assigns correct LCC reinforcements.
  - AI turns trigger sequentially when turn passes to an AI player.
  - Undo restores board and selection to previous state snapshot.

---

## Acceptance Criteria
- [ ] UI is 100% decoupled from game loop logic; UI only speaks to `GameController`.
- [ ] `LocalGameController` seamlessly handles full matches from start to victory/defeat.
- [ ] `LocalAITurnRunner` executes AI actions with smooth async pacing.
- [ ] All controller unit tests pass cleanly with `flutter test test/controllers/`.
