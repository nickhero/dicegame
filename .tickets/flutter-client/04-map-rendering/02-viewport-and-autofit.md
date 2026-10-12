# Ticket 04.2: Viewport Geometry & Auto-Fit Scaling

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-polygon-path-builder.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/map_viewport.dart`

## Description
Implement the responsive auto-fit coordinate transformation system. Scale and center the game board within the available screen canvas across different aspect ratios (mobile portrait, mobile landscape, tablet, desktop).

## Tasks
- [ ] Implement `MapViewport`:
  - Calculate total map bounding rectangle `(minX, minY, maxX, maxY)`.
  - Calculate uniform scale factor `scale = min(canvasWidth / mapWidth, canvasHeight / mapHeight) * padding`.
  - Calculate translation offsets `(dx, dy)` to center map on the canvas.
  - Provide bidirectional coordinate converters:
    - `screenToWorld(Offset screenPoint) -> Offset`
    - `worldToScreen(Offset worldPoint) -> Offset`
- [ ] Support pan/zoom wrapping via `InteractiveViewer` for XL size maps.

## Acceptance Criteria
- [ ] Map remains centered and fully visible on any screen size.
- [ ] Aspect ratio is preserved without distortion.
