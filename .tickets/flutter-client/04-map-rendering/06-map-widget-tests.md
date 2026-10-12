# Ticket 04.6: MapWidget Integration & Widget Tests

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `03-layered-map-painter.md`, `04-dice-stack-painter.md`, `05-pointer-hit-testing.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/map_widget.dart`
- **Test Path**: `packages/client_flutter/test/ui/map_widget_test.dart`

## Description
Assemble the complete `MapWidget` wrapped in a `RepaintBoundary` and write Flutter widget tests verifying initial render, tap interactions, and reactive visual updates.

## Tasks
- [ ] Assemble `MapWidget` combining `MapPainter`, `DiceStackPainter`, and `MapGestureDetector`.
- [ ] Write widget tests:
  - Renders all territories without overflow or layout exceptions.
  - Tapping an owned territory triggers `controller.selectTerritory()`.
  - Tapping an adjacent enemy territory triggers `controller.executeAttack()`.
  - Highlights update reactively when selected territory changes.

## Acceptance Criteria
- [ ] `MapWidget` renders cleanly and handles taps as expected.
- [ ] Tests pass cleanly with `flutter test test/ui/map_widget_test.dart`.
