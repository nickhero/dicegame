# Ticket 03.5: Controller Parity & Flow Unit Tests

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `02-local-game-controller.md`, `03-local-ai-turn-runner.md`
- **Target Path**: `packages/client_flutter/test/controllers/local_game_controller_test.dart`

## Description
Write a complete unit test suite for `LocalGameController` and `LocalAITurnRunner`, testing user input validation, attack resolution, turn transitions, AI looping, and undo functionality.

## Tasks
- [x] Port test cases from `packages/client/tests/controllers/LocalGameController.test.ts`.
- [x] Test human input scenarios:
  - Valid attack executes and updates dice counts.
  - Attacking non-neighbor or self is rejected.
  - Attacking with 1 die is rejected.
  - Attacking allied territory is rejected.
- [x] Test turn completion:
  - `endTurn()` awards correct reinforcement dice.
  - Turn advances to next player.
- [x] Test undo functionality:
  - Reverts last attack state and restored dice counts.
- [x] Run automated game to completion with `LocalGameController`.

## Acceptance Criteria
- [x] All controller unit tests pass cleanly: `flutter test test/controllers/`.
- [x] Zero logic discrepancies compared to TypeScript client controller tests.
