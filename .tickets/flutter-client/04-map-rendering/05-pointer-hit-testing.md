# Ticket 04.5: Pointer & Touch Hit-Testing

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-polygon-path-builder.md`, `02-viewport-and-autofit.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/map_gesture_detector.dart`
- **Test Path**: `packages/client_flutter/test/ui/map_hit_testing_test.dart`

## Description
Implement touch, click, and mouse hover hit-testing using vector polygon containment (`Path.contains`). Connect user taps directly to `GameController.selectTerritory`.

## Tasks
- [ ] Implement `MapGestureDetector`:
  - `onTapUp` / `onPointerDown`:
    - Map screen touch offset to world board coordinate via `viewport.screenToWorld()`.
    - Iterate cached territory `Path` objects and check `path.contains(worldOffset)`.
    - Dispatch `controller.selectTerritory(territoryId)` when a territory polygon contains the point.
  - `onHover` (desktop / mouse):
    - Update mouse cursor to `SystemMouseCursors.click` when hovering over selectable territories.
    - Provide hover details (owner, dice count, win odds).
- [ ] Write unit tests verifying hit-test coordinates against known polygon shapes.

## Acceptance Criteria
- [ ] Accurate hit-testing on both square and irregular hexagon boundary edges.
- [ ] Hover states and cursor styles work cleanly on desktop and web.
- [ ] `flutter test test/ui/map_hit_testing_test.dart` passes.
