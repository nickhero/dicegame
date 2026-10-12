# Ticket 03.1: Abstract GameController Interface & Event Contracts

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/07-engine-parity-test-suite.md`
- **Target Path**: `packages/client_flutter/lib/controllers/game_controller.dart` and `controller_events.dart`

## Description
Define the abstract `GameController` interface and typed event contracts in Dart. This contract decouples all Flutter UI widgets from match execution, allowing widgets to interact with `LocalGameController` and `OnlineGameController` identically.

## Tasks
- [ ] Define abstract `GameController`:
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
- [ ] Define `GameSpeed` enum (`normal`, `fast`, `instant`).
- [ ] Define event payloads: `BattleEvent`, `TurnChangedEvent`, `GameOverEvent`.

## Acceptance Criteria
- [ ] Interface compiles with zero warnings.
- [ ] All required UI interaction methods and reactive streams are specified.
