# Ticket 05.1: App Theme & Design System

- **Status**: pending
- **Priority**: 🔴 Critical (blocks all visual tickets)
- **Depends on**: none
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) (DS)
- **Target Path**: `packages/client_flutter/lib/ui/theme/` and `packages/client_flutter/lib/ui/widgets/`
- **Test Path**: `packages/client_flutter/test/ui/theme/`

## Description
Build the "Neo-Tabletop" design system: dark slate surfaces, frosted acrylic glass, a curated 8-player palette
with verified WCAG ratios, bundled typography, motion tokens and the tactile base components.
No screen may hard-code a color, duration, curve or shadow — everything comes from this package.

## Tasks
- [ ] Bundle fonts in `assets/fonts/` (Unbounded 600/800, Inter variable, JetBrains Mono 500) and register in `pubspec.yaml` (DS §3). Do **not** use `google_fonts` at runtime.
- [ ] `palette.dart`: `Palette` surfaces + semantic colors (DS §2.1–2.2), `PlayerPalette` with 8 `PlayerRamp`s + neutral (DS §2.3, §9). Index order must match `PLAYER_COLORS` in `@dicewars/shared`.
- [ ] `player_sigils.dart`: 8 sigil `Path` builders (DS §2.4) + optional pattern `ImageShader` per player.
- [ ] `typography.dart`: `AppType` tokens (DS §3) and `TextTheme` factory; all numeric styles use `FontFeature.tabularFigures()`.
- [ ] `tokens.dart`: `Space`, `Radii`, `Elevation` (`List<BoxShadow>` e0–e4), `Durations`, `AppCurves`, `Springs` (DS §4, §7).
- [ ] `materials.dart`: `Materials.glass()`, `Materials.slateButton()`, `GradientBoxBorder` (DS §5, §5.1), global noise `ImageShader` (DS §5.3).
- [ ] `graphics_tier.dart`: `GraphicsTier { full, lite }` + `FrameBudgetMonitor` using `SchedulerBinding.addTimingsCallback` (p90 raster > 12 ms over 120 frames → suggest `lite`) (DS §5.2).
- [ ] `glyphs.dart`: vector glyphs for power-ups & HUD actions (DS §6). Remove all emoji usage.
- [ ] `app_theme.dart`: `buildAppTheme(GameTheme)` with `NoSplash.splashFactory`, `ThemeExtension<GameTheme>` carrying `tier`, `motionScale`, `reduceMotion` (DS §9). `reduceMotion` = `MediaQuery.disableAnimationsOf(context) || settings.reduceMotion`.
- [ ] Reusable components in `widgets/`:
  - `GlassPanel`: `BackdropFilter` (σ 18) + `Materials.glass`, auto-falls back to opaque on `GraphicsTier.lite`.
  - `TactileButton` (replaces `GameButton`): see code concept below. Variants `primary` (player/ion color), `secondary` (slate), `ghost`, `danger`.
  - `GameCard`: `e2` slate card with `GradientBoxBorder` rim.
  - `GameBadge` / `StatPill`: chip with glyph + tabular number; animates value changes with a rolling counter (`AnimatedSwitcher` + vertical slide, `pop` curve).
  - `SegmentedPill`: glass track with a spring-driven sliding thumb (used for speed, grid type, size).
  - `PlayerSigilAvatar`: circular player ramp gradient + sigil + optional "active" breathing ring.

### Code concept — `TactileButton`
```dart
class TactileButton extends StatefulWidget { /* label, glyph, onPressed, variant, haptic */ }

class _TactileButtonState extends State<TactileButton> with SingleTickerProviderStateMixin {
  late final AnimationController _press = AnimationController.unbounded(vsync: this);
  bool _hover = false;

  void _to(double target) => _press.animateWith(
        SpringSimulation(Springs.snappy, _press.value, target, _press.velocity));

  @override
  Widget build(BuildContext context) => MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => setState(() => _hover = true),
        onExit: (_) => setState(() => _hover = false),
        child: GestureDetector(
          onTapDown: (_) { _to(1); AppHaptics.of(context).tap(); },
          onTapUp: (_) { _to(0); widget.onPressed?.call(); SoundService.of(context).play(Sfx.click); },
          onTapCancel: () => _to(0),
          child: AnimatedBuilder(
            animation: _press,
            builder: (context, child) {
              final p = _press.value.clamp(0.0, 1.0);
              return Transform.translate(
                offset: Offset(0, 2.5 * p - (_hover ? 1.0 : 0)),   // physically pushed into the table
                child: DecoratedBox(
                  decoration: Materials.slateButton(primary: widget.primary).copyWith(
                    boxShadow: Elevation.lerp(_hover ? Elevation.e3 : Elevation.e2, Elevation.e1, p),
                  ),
                  child: child,
                ),
              );
            },
            child: _Content(/* label in AppType.label, glyph */),
          ),
        ),
      );
}
```
Visual states: **idle** e2 · **hover** lift −1dp, e3, rim light 10%→16% · **pressed** +2.5dp, e1, inner top shade `#000@25%` · **disabled** 40% opacity, no shadow · **focus** 2px `accent` outer ring offset 3dp (keyboard).

## Acceptance Criteria
- [ ] `test/ui/theme/contrast_test.dart` recomputes WCAG ratios and asserts: text tokens ≥ 7:1 (except `textTertiary` ≥ 4.5), `ink` on every player `base` ≥ 7:1, every player `base` vs `board` ≥ 3:1.
- [ ] Golden tests for `TactileButton` (idle/hover/pressed/disabled), `GlassPanel` (full + lite), `StatPill`.
- [ ] No `Color(0x…)`, `Duration(…)` or `BoxShadow(…)` literals outside `lib/ui/theme/` (enforced by a simple grep test).
- [ ] Buttons have tactile press feedback (visual + sound + haptic) and visible keyboard focus.
