# Ticket 05.7: Singleplayer Screen Navigation & Flow Widget Tests

- **Status**: done
- **Priority**: 🟡 High
- **Depends on**: `02-menu-screen-and-rules.md`, `03-setup-screen.md`, `04-game-screen-and-hud.md`, `06-game-over-screen.md`
- **Target Path**: `packages/client_flutter/test/ui/screen_navigation_test.dart`

## Description
Write end-to-end Flutter widget tests simulating user interaction from the Main Menu through Match Setup, playing a turn, and concluding a match.

## Tasks
- [x] Create `screen_navigation_test.dart`.
- [x] Test flow:
  - [x] App launches on `MenuScreen`.
  - [x] Tap "Singleplayer" -> transitions to `SetupScreen`.
  - [x] Adjust player slots and tap "Start Game" -> transitions to `GameScreen`.
  - [x] Verify HUD renders player names and dice counts.
  - [x] Tap "End Turn" -> triggers turn transition.
  - [x] Trigger game over event -> transitions to `GameOverScreen`.
  - [x] Tap "Main Menu" -> returns to `MenuScreen`.

## Acceptance Criteria
- [x] Entire singleplayer screen lifecycle operates cleanly without widget assertion errors.
- [x] `flutter test test/ui/screen_navigation_test.dart` passes.

