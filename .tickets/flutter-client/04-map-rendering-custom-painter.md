# 04 - Map Rendering with CustomPainter and Hit Testing

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-dart-core-engine-port.md`, `03-game-controllers-and-state-management.md`
- **Target Directory**: `packages/client_flutter/lib/ui/game/`

## Description

Implement the core game board rendering using Flutter's high-performance `CustomPainter`. The painter renders polygon cell geometries for both square and hex grids, fills territories with player colors, highlights selected and attackable territories, renders fog-of-war masks, draws crisp stacked dice and power-up badges on territory centers, and provides accurate touch and mouse pointer hit testing.

---

## Subtasks

### 04.1 Polygon Geometry & Path Builder
- **Files**:
  - `packages/client_flutter/lib/ui/game/painters/territory_path_builder.dart`
  - `packages/client_flutter/test/ui/territory_path_builder_test.dart`
- [ ] Build `TerritoryPathBuilder`:
  - Calculate pixel vertices for individual cells:
    - Square cells: 4-vertex quad path with configurable cell size.
    - Hexagonal cells: 6-vertex flat-topped or pointy-topped hexagon path with radius $R$.
  - Combine cell paths per territory into a unified `Path` using path operations or outer boundary loop tracing.
  - Compute boundary stroke paths for territory borders (distinguishing internal cell lines vs outer borders).
  - Cache constructed `Path` objects per territory so they are not rebuilt every frame.

### 04.2 Viewport Geometry & Auto-Fit Coordinate System
- **Files**:
  - `packages/client_flutter/lib/ui/game/map_viewport.dart`
- [ ] Implement responsive auto-scaling:
  - Calculate bounding box of the entire map grid `(minX, minY, maxX, maxY)`.
  - Calculate scale factor and translation offset to center and fit the entire board inside any available screen dimensions (mobile portrait, mobile landscape, tablet, desktop).
  - Provide coordinate conversion helpers:
    - `screenToWorld(Offset screenOffset) -> Offset`
    - `worldToScreen(Offset worldOffset) -> Offset`
- [ ] Optionally wrap in Flutter's `InteractiveViewer` for smooth pinch-to-zoom and pan on large maps (XL size).

### 04.3 Layered Map Painter (`MapPainter`)
- **Files**:
  - `packages/client_flutter/lib/ui/game/painters/map_painter.dart`
- [ ] Implement multi-layered painting pipeline:
  - **Layer 1: Terrain Fills**: Fill each territory path with the owner's vibrant player color (`0x2196F3`, `0xF44336`, etc.) or neutral grey (`0x607D8B`). Apply subtle radial or directional lighting gradient for depth.
  - **Layer 2: Selection & Attack Highlights**:
    - Draw glowing cyan/white border around the currently selected territory.
    - Draw pulsing yellow/orange highlight border around valid enemy attack targets.
  - **Layer 3: Territory Borders**: Draw crisp dark dividing strokes (1.5–2.0 dp) along territory borders. Draw alliance badges or subtle mutual tinted borders between allied players.
  - **Layer 4: Fog of War Overlay**: For undiscovered or hidden territories, draw dark charcoal fill with diagonal hatch texture or shroud effect.
- [ ] Optimize `shouldRepaint`: only redraw when territory ownership, dice counts, selection, or highlight sets change.

### 04.4 Dice Stack & Power-Up Painter (`DiceStackPainter`)
- **Files**:
  - `packages/client_flutter/lib/ui/game/painters/dice_stack_painter.dart`
- [ ] Implement stacked dice visual rendering at each territory centroid:
  - Render 1 to 8 dice using stacked 2.5D isometric dice blocks or rounded square tiles with high-contrast pips.
  - Use offset stacking (each die placed slightly higher on the Y-axis) to create tangible depth and visual height reflecting army strength.
  - Display numeric count badge for immediate readability on mobile screens.
- [ ] Render Power-Up Badges:
  - Draw shield icon (`🛡️`), charge icon (`⚡`), fortify icon (`🏰`), or reinforce icon (`🎲`) beside the dice stack when present on a territory.

### 04.5 Pointer & Touch Hit-Testing
- **Files**:
  - `packages/client_flutter/lib/ui/game/map_gesture_detector.dart`
  - `packages/client_flutter/test/ui/map_hit_testing_test.dart`
- [ ] Implement gesture handling:
  - Detect `onTapUp` / `onPointerDown`:
    - Convert touch coordinate to world coordinate.
    - Iterate through cached territory paths and test containment via `path.contains(worldPoint)`.
    - Dispatch `controller.selectTerritory(id)` when hit.
  - Detect `onHover` (desktop / mouse):
    - Update cursor to `SystemMouseCursors.click` when hovering over selectable territories.
    - Show hover tooltip displaying territory info (Owner, Dice count, Win probability against selected attacker).

### 04.6 Widget Integration & Testing
- **Files**:
  - `packages/client_flutter/lib/ui/game/map_widget.dart`
  - `packages/client_flutter/test/ui/map_widget_test.dart`
- [ ] Assemble `MapWidget` wrapped in `RepaintBoundary`.
- [ ] Write widget tests:
  - Renders all territories without exceptions.
  - Tapping a territory fires the expected selection callback.
  - Highlights update reactively when selected territory changes.

---

## Acceptance Criteria
- [ ] Both Square and Hexagonal maps render with crisp, artifact-free vector boundaries.
- [ ] Map automatically centers and scales to fit any screen aspect ratio.
- [ ] Dice stacks and power-up icons render clearly with tangible visual depth.
- [ ] Tapping anywhere on a territory triggers precise hit-detection.
- [ ] Hover tooltips work smoothly on desktop/web.
- [ ] Widget tests pass with `flutter test test/ui/`.
