# Ticket 04.3: Layered Map Painter ("Physical Tiles")

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-polygon-path-builder.md`, `02-viewport-and-autofit.md`, `../05-singleplayer-ui/01-app-theme-and-design-system.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §1, §2.3, §4
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/map_painter.dart` (+ `board_background_painter.dart`, `highlight_painter.dart`)

## Description
Render territories as **raised, beveled game tiles on a slate table** instead of flat fills. The painter is split
into a *static* layer (cached as `ui.Picture`) and *dynamic* layers (highlights, pulses) that repaint via
`CustomPainter(repaint: listenable)` without rebuilding widgets.

## Layer Stack (bottom → top)
| # | Layer | Repaints when | Technique |
|---|---|---|---|
| L0 | Board background | resize only | Shader `board.frag` (slate noise + vignette) or fallback radial gradient `boardLift → board` + noise `ImageShader` |
| L1 | Tile shadows | ownership/geometry change | per territory: `path.shift(Offset(2,4)*h)` filled `#000@40%`, `MaskFilter.blur(normal, 3*h)` |
| L2 | Tile extrusion (side wall) | ownership change | `path.shift(Offset(0, wallH))` filled with ramp `deep`; draw in **ascending centroid-y order** (painter's algorithm) |
| L3 | Tile top face | ownership change | radial gradient: center `light`@ 30% blend → `base` → edge `Color.lerp(base, deep, .25)`; focal point offset towards key light (−0.35, −0.45) |
| L4 | Bevel / rim light + inner shade | ownership change | clip to path; stroke highlight shifted (−1,−1) and inner shadow via `PathOperation.difference` (code below) |
| L5 | Gutters | geometry change | stroke perimeter paths with `gutter` color, width 2.0–3.0 dp → visually insets tiles (Flutter has no path inset) |
| L6 | Alliance seams | alliance change | dashed `light`-colored seam + small interlocked-rings glyph at shared-border midpoint |
| L7 | Fog of War | visibility change + time | see Ticket 06.7 (shader); fallback: `#0A0D13@85%` + noise |
| L8 | Dynamic highlights | animation tick | hover, selection, targets, win-odds (Ticket 04.5 / below) |

L0–L6 are recorded once into a `ui.Picture` (`PictureRecorder`) keyed by a `BoardVisualHash(ownerIds, alliances, fogMask, size, dpr)`
and replayed with `canvas.drawPicture()`. Only L7/L8 paint every frame.

### Code concept — bevel & inner shade (L4)
```dart
void paintBevel(Canvas canvas, Path tile, PlayerRamp ramp, double h) {
  final bounds = tile.getBounds();
  canvas.save();
  canvas.clipPath(tile);

  // 1) Rim light: top-left edge catches the key light.
  canvas.drawPath(
    tile.shift(const Offset(1.2, 1.6)),   // shifting the *stroke* inward on the opposite side exposes only the TL rim
    Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..color = ramp.light.withValues(alpha: 0.55)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.2),
  );

  // 2) Inner shade on bottom-right: big rect minus shifted tile → blurred ring hugging the BR inner edge.
  final ring = Path.combine(
    PathOperation.difference,
    Path()..addRect(bounds.inflate(24)),
    tile.shift(const Offset(-2.0, -2.6)),
  );
  canvas.drawPath(ring, Paint()
    ..color = ramp.deep.withValues(alpha: 0.65)
    ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.0));

  canvas.restore();
}
```
`Path.combine` is expensive → done only during Picture recording, never per frame.

### Elevation states (per territory, animated in L8 by re-drawing that single tile on top)
| State | Height h | Wall | Extra |
|---|---|---|---|
| idle | 1.0 | 3 dp | — |
| hover (own, can attack) | 1.6 | 4 dp | rim light ×1.4, `Springs.snappy` |
| selected | 2.4 | 6 dp | outer glow `accent` (see 04.5), dice stack lifts −3 dp |
| valid target | 1.0 | 3 dp | breathing edge glow `defeat`→`warning`, 1.4 s loop |
| invalid / not adjacent (while selecting) | 1.0 | 3 dp | desaturate 35% via `ColorFilter.matrix` on top face |
| eliminated-player remnants | — | — | n/a (territories are always owned) |

## Tasks
- [ ] Implement `BoardBackgroundPainter` (L0) with shader + fallback.
- [ ] Implement `MapPainter` static layers L1–L6 recorded into a cached `ui.Picture`; invalidate via `BoardVisualHash`.
- [ ] Implement `HighlightPainter` (L8) with `repaint: Listenable.merge([hoverAnim, selectAnim, pulseTicker])`.
- [ ] Desaturation of non-interactive tiles while a source is selected (focus mode).
- [ ] Per-territory lift animation driven by a `Map<int, double> heights` updated through springs (no widget rebuild).
- [ ] `shouldRepaint` compares only the relevant hash/listenables.
- [ ] `GraphicsTier.lite`: skip L1 blur (hard offset shadow), skip L4 inner shade, solid gutter.

## Acceptance Criteria
- [ ] 120 FPS on iPhone 13 / Pixel 7 class, 60 FPS on 2019 mid-range Android at XL map (frame raster < 8 ms p90 on `full`). Verified with `flutter run --profile` + `FrameTiming` log.
- [ ] Golden tests: square + hex grid, idle / selected / target / focus-mode / lite tier.
- [ ] Territories read as physical tiles (shadow, wall, rim) in screenshots at 1× and 3× DPR.
- [ ] Clear distinction between selected, attackable, non-interactive, neutral and allied territories without relying on hue alone.
