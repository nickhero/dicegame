# Ticket 07.6: Network & Online Flow Integration Tests

- **Status**: completed
- **Priority**: 🟡 High
- **Depends on**: `04-online-game-controller.md`, `05-multiplayer-screens-and-chat.md`
- **Target Path**: `packages/client_flutter/test/network/full_online_flow_test.dart`

## Description
Write integration tests testing the complete online flow (auth, lobby join, waiting room readiness, socket event processing, and match execution) using mock sockets.

## Tasks
- [x] Create `full_online_flow_test.dart`.
- [x] Implement mock Socket.IO server responses:
  - [x] Simulate connection and JWT token verification.
  - [x] Simulate room creation and player join.
  - [x] Simulate server state updates, battle results, and turn timer countdowns.
  - [x] Assert that `OnlineGameController` accurately reflects received server states.
- [x] Test disconnect & reconnect:
  - [x] Simulate network drop and verify client attempts reconnection.

## Acceptance Criteria
- [x] Mock online flow runs end-to-end without network hanging or exceptions.
- [x] All network tests pass cleanly with `flutter test test/network/`.

