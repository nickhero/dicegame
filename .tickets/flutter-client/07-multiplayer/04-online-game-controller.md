# Ticket 07.4: OnlineGameController Implementation

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `03-game-socket-service.md`, `../03-controllers/01-game-controller-interface.md`
- **Target Path**: `packages/client_flutter/lib/controllers/online_game_controller.dart`
- **Test Path**: `packages/client_flutter/test/controllers/online_game_controller_test.dart`

## Description
Implement the `GameController` interface for online matches (`OnlineGameController`). Translate user interactions into socket action messages and map incoming server events to reactive controller streams.

## Tasks
- [ ] Implement `OnlineGameController` implementing `GameController`:
  - `selectTerritory(int id)`: Updates local UI selection only.
  - `executeAttack(int fromId, int toId)`: Emits `action:attack` with acknowledgement callback.
  - `endTurn()`: Emits `action:endTurn` with acknowledgement callback.
  - `surrender()`: Emits `action:surrender`.
  - `proposeAlliance(int targetPlayerIndex)`: Emits `action:proposeAlliance`.
- [ ] Map server push events to controller streams:
  - `game:battleResult` -> `battleStream`.
  - `game:turnTimer` -> `turnTimerStream`.
  - Error messages -> `toastStream`.
- [ ] Port unit tests from `packages/client/tests/controllers/OnlineGameController.test.ts`.

## Acceptance Criteria
- [ ] Controller conforms fully to `GameController` contract.
- [ ] Accurately sends player intents to backend server and updates UI state.
- [ ] Tests pass cleanly with `flutter test test/controllers/online_game_controller_test.dart`.
