# Ticket 03.4: Riverpod State Management Providers

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `02-local-game-controller.md`
- **Target Path**: `packages/client_flutter/lib/controllers/game_providers.dart`

## Description
Set up Riverpod providers and reactive notifiers to expose granular game state slices to Flutter widgets, preventing unnecessary rebuilds of unchanged UI components.

## Tasks
- [x] Define Riverpod providers:
  - `gameControllerProvider`: Holds active `GameController` instance.
  - `gameStateProvider`: Emits `GameState` updates.
  - `selectedTerritoryProvider`: Currently focused territory ID (nullable).
  - `attackableTerritoriesProvider`: Set of valid target territory IDs for the selected territory.
  - `activePlayerProvider`: Currently active turn player object.
  - `gameSpeedProvider`: User-selected game speed (`normal`, `fast`, `instant`).
- [x] Ensure proper lifecycle disposal when screens unmount.

## Acceptance Criteria
- [x] Riverpod providers correctly bridge the controller layer to UI widgets.
- [x] Granular providers trigger widget rebuilds only when their specific slice changes.
