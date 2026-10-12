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

## 🎨 Premium Add-On — HUD-aware fitting & cinematic camera
- [ ] `MapViewport.fit(size, {EdgeInsets occlusion})`: the floating HUD (Ticket 05.4) reports its occupied insets; auto-fit uses the *unoccluded* rect so no territory sits under glass. Insets animate with `Springs.gentle` when HUD elements expand/collapse.
- [ ] `CameraController` (wraps `TransformationController`) with `focusOn(Rect worldRect, {double zoom = 1.18, Duration d})` for battle punch-in (06.3) and `reset()`. Uses `Matrix4Tween` + `AppCurves.settle`.
- [ ] Subtle **table tilt** on desktop (`GraphicsTier.full`, not on reduceMotion): `Matrix4.identity()..setEntry(3, 2, 0.0006)..rotateX(-0.04 * pointerY)..rotateY(0.04 * pointerX)` applied to the board layer only (max ±2.3°) — gives depth without hurting hit-testing (apply inverse in `screenToWorld`).
- [ ] Pinch/zoom bounds: min = fit, max = 2.5×; double-tap toggles fit ↔ 1.8× around the tap point.
