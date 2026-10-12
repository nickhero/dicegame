# Ticket 04.3: Layered Map Painter

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-polygon-path-builder.md`, `02-viewport-and-autofit.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/map_painter.dart`

## Description
Implement the high-performance `CustomPainter` to render all territory visual layers: player color fills, dark dividing borders, selection outlines, valid attack target pulses, and fog of war masks.

## Tasks
- [ ] Implement `MapPainter extends CustomPainter`:
  - **Layer 1: Territory Fills**: Fill territory paths using player owner color or neutral grey with subtle radial gradient shading.
  - **Layer 2: Selection & Attack Highlights**:
    - Draw glowing cyan stroke around currently selected territory.
    - Draw pulsing yellow/orange stroke around valid attack targets.
  - **Layer 3: Territory Borders**: Draw dark 1.5–2.0 dp divider strokes along territory borders. Draw alliance badges on shared borders.
  - **Layer 4: Fog of War Mask**: Draw dark translucent shroud over undiscovered territories.
- [ ] Implement efficient `shouldRepaint`: only redraw when territory owners, dice counts, selected territory, or highlights change.

## Acceptance Criteria
- [ ] Smooth 60/120 FPS rendering on target devices.
- [ ] Clear visual distinction between selected, attackable, neutral, and allied territories.
