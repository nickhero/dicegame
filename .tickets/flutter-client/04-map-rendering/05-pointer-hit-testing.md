# Ticket 04.5: Pointer, Touch Hit-Testing & Tactical Previews

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-polygon-path-builder.md`, `02-viewport-and-autofit.md`, `../01-core-engine/05-dice-battle-resolution.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §2.2, §7
- **Target Path**: `packages/client_flutter/lib/ui/game/map_gesture_detector.dart`, `painters/highlight_painter.dart`, `widgets/win_odds_pill.dart`
- **Test Path**: `packages/client_flutter/test/ui/map_hit_testing_test.dart`

## Description
Hit-testing via `Path.contains` plus the **interaction feedback layer**: hover light on edges, selection glow,
and win-odds projected directly onto the shared border between source and target.

## Tasks
### Hit-testing (unchanged core)
- [ ] `onTapUp` / `onPointerDown`: `viewport.screenToWorld()` → bounding-box prefilter → `path.contains()` → `controller.selectTerritory(id)`.
- [ ] Touch slop: if no polygon contains the point, pick the nearest centroid within 14 dp (fat-finger tolerance on mobile).
- [ ] `onHover`: `SystemMouseCursors.click` on actionable territories, `basic` otherwise.
- [ ] Unit tests for hit coordinates on square + hex boundaries.

### Hover light (desktop / web)
- [ ] Hovered tile lifts (04.3 elevation `hover`) and its perimeter gets an **edge glow**: stroke 2 dp `ramp.light` + second stroke 6 dp `ramp.glow` with `MaskFilter.blur(BlurStyle.outer, 4)`.
- [ ] Glow intensity follows a `Springs.snappy` value 0→1 (in) / `short` ease-out (out). Moving between tiles cross-fades, never hard cuts.

### Selection
- [ ] Selected tile: `accent` (#7CF5FF) double stroke (2 dp core + 10 dp outer blur) with a slow **light sweep**: a `SweepGradient` shader along the stroke rotating once per 2.4 s (`GradientRotation(t * 2π)`).
- [ ] All adjacent attackable enemies switch to `valid target` state (04.3); everything else enters focus-mode desaturation.

### Win-odds projection (signature feature)
- [ ] Requires `TerritoryPathBuilder.sharedBorder(a, b) → Path` (add to 04.1).
- [ ] While a source is selected, hovering (desktop) or *long-pressing* (mobile, 280 ms) a valid target:
  - Shared border segment is stroked 4 dp with a color from the odds ramp: `defeat #FF7A86` (≤ 35%) → `warning #FFC247` (50%) → `victory #34E08A` (≥ 75%), lerped in OKLab-ish space (`Color.lerp` is fine for v1).
  - A **`WinOddsPill`** pops (`easeOutBack`, `medium`) at the border midpoint, offset outward 10 dp: `"72%"` in `AppType.stat`, attacker sigil vs defender sigil, plus modifier glyphs (⚡ Charge +2 dice, 🛡 Shield +3) if present.
  - Odds come from the shared engine probability function (power-up adjusted), memoized per `(atkDice, defDice, charge, shield)`.
- [ ] On mobile, a first tap on a target shows the pill and a pulsing "tap again to attack" ring; the second tap attacks (setting "Confirm attacks", default **on** for touch, **off** for mouse).

```dart
Color oddsColor(double p) => p < 0.5
    ? Color.lerp(Palette.defeat, Palette.warning, (p - 0.35).clamp(0, 0.15) / 0.15)!
    : Color.lerp(Palette.warning, Palette.victory, ((p - 0.5) / 0.25).clamp(0, 1))!;
```

### Hover details tooltip
- [ ] Desktop: after 450 ms hover, a small glass tooltip shows owner name + sigil, dice, power-up, and (if a source is selected) odds. Uses `CompositedTransformFollower` anchored to the tile centroid.

## Acceptance Criteria
- [ ] Accurate hit-testing on square and hex boundaries; fat-finger fallback covered by tests.
- [ ] Win-odds pill values match the engine probability table (GAME_LOGIC.md) within ±0.5% (unit test).
- [ ] Hover/selection animations never trigger widget rebuilds of `MapWidget` (verified with `debugPrintRebuildDirtyWidgets` in a test).
- [ ] `flutter test test/ui/map_hit_testing_test.dart` passes.

## ✨ FX References
- [FX #2 Light-Sweep Ring](../FX_COOKBOOK.md#2--light-sweep-ring) for selection · Bonus: hover pre-lift, invalid tap "nope".
