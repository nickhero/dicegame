# DiceWars Flutter — Design System & Theme Spec ("Neo-Tabletop")

> Single source of truth for all visual tickets in Phase 04–06. Every token below maps 1:1 to a Dart
> constant in `packages/client_flutter/lib/ui/theme/`. Tickets reference sections as `DS §n`.

---

## §1 Art Direction — "Neo-Tabletop / Modern Tactical"

**One-liner:** *A night-time war table made of dark slate and frosted acrylic, lit by a single warm
key light from the top-left. Territories are raised, beveled game tiles; dice are glossy ceramic.*

| Pillar | Rule | Reference |
|---|---|---|
| **Physical, not flat** | Every interactive object has height: drop shadow + rim light + inner shade. Nothing is a flat fill. | Bad North, Polytopia (tiles) |
| **One light source** | Key light at **-45° (top-left), elevation 55°**. Highlights always top-left, shadows always bottom-right (offset `(+2, +4)` × elevation). | Mini Metro (consistency) |
| **Calm board, loud moments** | Idle board is desaturated-ish, low motion. Saturation, glow, particles are *earned* by events (battle, conquest, turn start). | Hearthstone |
| **Glass over slate** | UI chrome = frosted acrylic floating *above* the table (blur + 1px light rim + inner noise). The map is never framed by opaque bars. | visionOS, Dune: Imperium digital |
| **Readability first** | Dice count readable at 1 glance at 360dp width. Colors never the only carrier of meaning (player sigils, §2.4). | — |

Forbidden: pure black `#000`, pure white `#FFF` text, default Material ripples, default `Card` elevation
shadows, emoji icons in production (replace 🛡️⚡🏰🎲 with vector glyphs, §6).

---

## §2 Color

All ratios below were computed with the WCAG 2.x relative-luminance formula
(script: `scratch/palette.py` in the design conversation; re-run in CI via `test/ui/theme/contrast_test.dart`).

### §2.1 Surfaces (Slate)

| Token | Hex | Usage |
|---|---|---|
| `board` | `#0A0D13` | App/board background base (behind texture shader) |
| `boardLift` | `#0F131B` | Vignette center tint |
| `surface` | `#121722` | Opaque panels, sheets |
| `surfaceRaised` | `#1A2030` | Buttons (idle), list rows |
| `surfaceHigh` | `#232B3D` | Hover / pressed raised |
| `glassFill` | `#121722` @ 62% | Frosted HUD glass tint |
| `glassRim` | `#FFFFFF` @ 10% | 1px top/left rim on glass |
| `glassShade` | `#000000` @ 35% | 1px bottom/right rim on glass |
| `gutter` | `#07090D` | Gaps between territories |

### §2.2 Text & Semantic (contrast vs `surface #121722`)

| Token | Hex | Ratio | WCAG |
|---|---|---|---|
| `textPrimary` | `#F4F7FB` | 16.7 : 1 | AAA |
| `textSecondary` | `#A9B4C6` | 8.6 : 1 | AAA |
| `textTertiary` | `#7F8AA0` | 5.2 : 1 | AA (only ≥ 14sp bold / captions, never critical info) |
| `victory` | `#34E08A` | 10.4 : 1 | AAA |
| `defeat` | `#FF7A86` | 7.2 : 1 | AAA |
| `warning` | `#FFC247` | 11.2 : 1 | AAA |
| `accent` (selection/focus "Ion") | `#7CF5FF` | 14.0 : 1 | AAA |

### §2.3 Player Palette

Each player has a 5-step ramp. `base` = top face fill, `light` = rim/bevel highlight, `deep` = extrusion
side wall & shadow tint, `glow` = `base` @ 55% for bloom, `ink` = text color *on* `base` (always `#0A0D13`).

| # | Name | `base` | HSL | `light` | `deep` | base vs board | ink on base |
|---|---|---|---|---|---|---|---|
| 0 | **Cyber Cobalt** | `#5E9BFF` | 217° 100% 68% | `#9BC1FF` | `#0E59D5` | 7.05 : 1 | **7.05 AAA** |
| 1 | **Crimson Rose** | `#FF6E88` | 350° 100% 72% | `#FFABBA` | `#E40F35` | 7.26 : 1 | **7.26 AAA** |
| 2 | **Emerald Moss** | `#2ED47A` | 147° 66% 51% | `#61DE9A` | `#1F6841` | 10.0 : 1 | **10.0 AAA** |
| 3 | **Radiant Amber** | `#FFB224` | 39° 100% 57% | `#FFC861` | `#9E6A0A` | 10.8 : 1 | **10.8 AAA** |
| 4 | **Royal Violet** | `#B28BFF` | 260° 100% 77% | `#DBC8FF` | `#651FF1` | 7.44 : 1 | **7.44 AAA** |
| 5 | **Neon Teal** | `#1FE0CF` | 175° 76% 50% | `#55E7DB` | `#186D65` | 11.7 : 1 | **11.7 AAA** |
| 6 | Solar Ember *(online 7–8p)* | `#FF8A3D` | 24° 100% 62% | `#FFAF7A` | `#B64F0C` | 8.3 : 1 | 8.3 AAA |
| 7 | Pearl Frost *(online 7–8p)* | `#DCE3EE` | 217° 35% 90% | `#FFFFFF`* | `#94A3BC` | 15.1 : 1 | 15.1 AAA |
| – | Neutral / unowned | `#4A5468` | 220° 17% 35% | `#5E6A82` | `#1E2330` | 2.6 : 1 | — |

\* Pearl's `light` is the only place a near-white is allowed (rim only, never text).

**Rules**
- Text on a player color is **always `ink #0A0D13`** (≥ 7:1 for all 8). Never white-on-color.
- Dice count badges sit on a dark glass chip (`#0A0D13` @ 85%, text `textPrimary` → 18 : 1) with a 1.5px player-color ring.
- Shared constants: `@dicewars/shared` `PLAYER_COLORS` has 8 entries; the Flutter palette replaces the
  *visuals* only — the index order must stay identical so online games map players consistently.

### §2.4 Colorblind Safety — Player Sigils
Each player also owns a sigil drawn on dice tops (pip-color rim), HUD avatars and the win-odds pill:
`0 ◆ diamond · 1 ▲ triangle · 2 ● circle · 3 ■ square · 4 ✦ star · 5 ⬢ hexagon · 6 ✚ cross · 7 ◐ half-moon`.
Setting `Settings › Accessibility › Player patterns` additionally overlays a 6% opacity stripe/dot
pattern (`ImageShader`, 16px tile) per player on territory fills.

---

## §3 Typography

Fonts are **bundled assets** (no `google_fonts` runtime fetch → offline parity + deterministic golden tests). All OFL-licensed.

| Role | Family | Weights | Notes |
|---|---|---|---|
| Display (title, battle totals, dice counts, banners) | **Unbounded** | 600, 800 | Wide geometric; numerals read well at small sizes |
| UI / HUD / body | **Inter** (variable) | 400, 500, 600, 700 | Always `FontFeature.tabularFigures()` for numbers |
| Mono (seed, debug, log timestamps) | **JetBrains Mono** | 500 | Optional |

| Token | Family | Size / Line | Weight | Tracking | Usage |
|---|---|---|---|---|---|
| `displayHero` | Unbounded | 56 / 60 | 800 | -1.5% | Menu title, Game Over "VICTORY" |
| `displayL` | Unbounded | 36 / 40 | 800 | -1% | Battle totals |
| `displayM` | Unbounded | 24 / 28 | 600 | 0 | Section titles, banners |
| `diceCount` | Unbounded | 13 / 13 | 800 | 0 | Badge on map (scales with zoom, min 11) |
| `titleM` | Inter | 18 / 24 | 700 | 0 | Card titles |
| `body` | Inter | 15 / 22 | 500 | 0 | Rules, descriptions |
| `label` | Inter | 13 / 16 | 600 | +4% UPPER | Buttons, pills |
| `stat` | Inter | 14 / 16 | 700 | 0 | HUD numbers (tabular) |
| `caption` | Inter | 12 / 16 | 500 | +2% | Log, hints |

HUD text clamps `TextScaler` to `0.9–1.3` to protect layout; Rules/Settings scale freely.

---

## §4 Space, Radius, Elevation

- **Spacing (4pt grid):** `xxs 2 · xs 4 · s 8 · m 12 · l 16 · xl 24 · xxl 32 · xxxl 48`
- **Radius:** `chip 999 · s 8 · m 14 · l 20 · xl 28` (glass panels use `l`, buttons `m`)
- **Hit targets:** ≥ 44×44 dp (mobile), ≥ 32×32 (desktop pointer).

**Elevation = height of a physical object above the table** (drives shadow + rim intensity):

| Level | Height | Shadow (offset / blur / color) | Rim light | Usage |
|---|---|---|---|---|
| `e0` | 0 | — | — | Board texture |
| `e1` | 2 | `(1,2)` / 3 / `#000` @ 40% | 6% | Territory tile (idle) |
| `e2` | 6 | `(2,5)` / 10 / `#000` @ 45% | 10% | Hovered tile, buttons |
| `e3` | 12 | `(3,10)` / 22 / `#000` @ 50% | 12% | Selected tile, HUD glass |
| `e4` | 24 | `(4,18)` / 40 / `#000` @ 55% | 14% | Modals, Battle Stage |

---

## §5 Materials (BoxDecoration recipes)

```dart
abstract final class Materials {
  /// Frosted acrylic. Wrap with BackdropFilter(ImageFilter.blur(sigmaX: 18, sigmaY: 18)).
  static BoxDecoration glass({double radius = Radii.l, Color? tint}) => BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        gradient: LinearGradient(
          begin: Alignment.topLeft, end: Alignment.bottomRight,
          colors: [
            (tint ?? Palette.surface).withValues(alpha: 0.70),
            (tint ?? Palette.surface).withValues(alpha: 0.52),
          ],
        ),
        border: const GradientBoxBorder(), // custom: 1px rim, white@10% TL → black@35% BR (see §5.1)
        boxShadow: Elevation.e3,
      );

  /// Tactile slate button (idle). Pressed state = translateY(+2) + Elevation.e1 + inner shade.
  static BoxDecoration slateButton({bool primary = false, Color? playerColor}) => BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.m),
        gradient: LinearGradient(
          begin: Alignment.topCenter, end: Alignment.bottomCenter,
          colors: primary
              ? [playerColor ?? Palette.accent, Color.lerp(playerColor ?? Palette.accent, Palette.board, .35)!]
              : const [Palette.surfaceHigh, Palette.surfaceRaised],
        ),
        boxShadow: Elevation.e2,
      );
}
```

### §5.1 Glass rim (`GradientBoxBorder`)
Flutter's `Border` cannot take a gradient → implement a tiny `BoxBorder` subclass whose `paint()` draws an
`RRect` stroke with `Paint()..shader = LinearGradient(...).createShader(rect)`. ~40 LOC, unit-tested.

### §5.2 Glass performance budget
- Max **3 simultaneous `BackdropFilter`s** on mobile. Group HUD glass in one `BackdropGroup` and use `BackdropFilter.grouped` (Flutter ≥ 3.29), otherwise one full-width filter clipped by `ClipPath`.
- `GraphicsTier.lite` (auto when the frame raster time p90 > 12 ms for 120 frames, or user toggle) swaps blur for an opaque `surface` @ 92% fill. All recipes must accept a tier.

### §5.3 Noise
A 128px tileable noise PNG (`assets/textures/noise_128.png`, 3% opacity, `BlendMode.overlay`) is applied to glass and
board to kill banding on gradients. One `ImageShader`, cached globally.

---

## §6 Iconography
Custom vector glyph set (`lib/ui/theme/glyphs.dart`, drawn as `Path`s, 24-unit grid, 2px stroke, rounded caps):
`shield`, `charge` (lightning chevron), `fortify` (tower w/ arrow), `reinforce` (die +), `alliance` (interlocked rings),
`endTurn` (hourglass→arrow), `undo`, `speed1x/2x/3x`, `fog`. Power-up glyphs have a fixed accent each:
Shield `#7CF5FF`, Charge `#FFC247`, Fortify `#B28BFF`, Reinforce `#34E08A`.

---

## §7 Motion

### §7.1 Duration tokens (× `MotionScale`)
| Token | ms | Usage |
|---|---|---|
| `micro` | 90 | Press-down, hover in |
| `short` | 160 | Hover out, toggles, chip changes |
| `medium` | 260 | Panels, page elements |
| `long` | 420 | Screen transitions, conquest flip |
| `dramatic` | 700 | Battle intro, Game Over reveals |

`MotionScale`: `GameSpeed.normal = 1.0`, `fast = 0.5`, `instant = 0.0`; **`reduceMotion` (OS
`MediaQuery.disableAnimationsOf` or in-app toggle) forces ≤ 0.35 and disables shake, parallax, slow-mo, particles > 24.**

### §7.2 Curves
| Token | Curve | Usage |
|---|---|---|
| `enter` | `Curves.easeOutCubic` | Default appear |
| `exit` | `Curves.easeInCubic` | Default disappear |
| `pop` | `Curves.easeOutBack` | Badges, pills, dice landing |
| `settle` | `Cubic(0.16, 1, 0.3, 1)` ("expo-out") | Camera, counters |
| `elastic` | `ElasticOutCurve(0.55)` | **Only** victory stamps & medals |

### §7.3 Springs (`SpringDescription.withDampingRatio`)
```dart
abstract final class Springs {
  static final snappy = SpringDescription.withDampingRatio(mass: 1, stiffness: 600, ratio: 0.72); // buttons, hover lift
  static final bouncy = SpringDescription.withDampingRatio(mass: 1, stiffness: 320, ratio: 0.45); // dice land, badges
  static final gentle = SpringDescription.withDampingRatio(mass: 1, stiffness: 140, ratio: 0.90); // camera, panels
}
// Usage: controller.animateWith(SpringSimulation(Springs.snappy, from, to, velocity));
```

---

## §8 Audio-Visual-Haptic Sync (see Ticket 06.6)
Perceptual window (ITU-R BT.1359): audio may lead by ≤ 45 ms or lag by ≤ 125 ms before users notice.
We target **audio lands 0–15 ms *after* the visual impact frame**, haptic **at** the impact frame.
Per-platform output latency is compensated by firing cues early:

| Platform | Audio pre-fire | Haptic pre-fire |
|---|---|---|
| iOS | 12 ms | 8 ms |
| Android | 40 ms (calibratable 20–90) | 18 ms |
| macOS / Windows / Linux | 18 ms | — |
| Web | 30 ms | — |

---

## §9 Dart Skeleton (`lib/ui/theme/`)

```
theme/
  palette.dart        // Palette (§2.1–2.2) + PlayerPalette ramps (§2.3)
  player_sigils.dart  // §2.4 Path builders
  typography.dart     // AppType (§3), TextTheme factory
  tokens.dart         // Space, Radii, Elevation, Durations, Curves, Springs
  materials.dart      // Materials + GradientBoxBorder (§5)
  glyphs.dart         // §6
  graphics_tier.dart  // GraphicsTier + auto-detector (§5.2)
  app_theme.dart      // ThemeData + ThemeExtension<GameTheme>
```

```dart
@immutable
class PlayerRamp {
  const PlayerRamp(this.name, this.base, this.light, this.deep, this.sigil);
  final String name;
  final Color base, light, deep;
  final Sigil sigil;
  Color get glow => base.withValues(alpha: 0.55);
  Color get ink => Palette.board;
}

abstract final class PlayerPalette {
  static const ramps = <PlayerRamp>[
    PlayerRamp('Cyber Cobalt',  Color(0xFF5E9BFF), Color(0xFF9BC1FF), Color(0xFF0E59D5), Sigil.diamond),
    PlayerRamp('Crimson Rose',  Color(0xFFFF6E88), Color(0xFFFFABBA), Color(0xFFE40F35), Sigil.triangle),
    PlayerRamp('Emerald Moss',  Color(0xFF2ED47A), Color(0xFF61DE9A), Color(0xFF1F6841), Sigil.circle),
    PlayerRamp('Radiant Amber', Color(0xFFFFB224), Color(0xFFFFC861), Color(0xFF9E6A0A), Sigil.square),
    PlayerRamp('Royal Violet',  Color(0xFFB28BFF), Color(0xFFDBC8FF), Color(0xFF651FF1), Sigil.star),
    PlayerRamp('Neon Teal',     Color(0xFF1FE0CF), Color(0xFF55E7DB), Color(0xFF186D65), Sigil.hexagon),
    PlayerRamp('Solar Ember',   Color(0xFFFF8A3D), Color(0xFFFFAF7A), Color(0xFFB64F0C), Sigil.cross),
    PlayerRamp('Pearl Frost',   Color(0xFFDCE3EE), Color(0xFFFFFFFF), Color(0xFF94A3BC), Sigil.halfMoon),
  ];
  static const neutral = PlayerRamp('Neutral', Color(0xFF4A5468), Color(0xFF5E6A82), Color(0xFF1E2330), Sigil.none);
  static PlayerRamp of(int playerIndex) => ramps[playerIndex % ramps.length];
}

@immutable
class GameTheme extends ThemeExtension<GameTheme> {
  const GameTheme({required this.tier, required this.motionScale, required this.reduceMotion});
  final GraphicsTier tier;
  final double motionScale;
  final bool reduceMotion;
  Duration d(Duration base) => base * (reduceMotion ? math.min(motionScale, .35) : motionScale);
  // copyWith / lerp omitted
}

ThemeData buildAppTheme(GameTheme game) => ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: Palette.board,
      splashFactory: NoSplash.splashFactory,          // no Material ripples
      colorScheme: const ColorScheme.dark(
        surface: Palette.surface, primary: Palette.accent, onPrimary: Palette.board,
        error: Palette.defeat, onSurface: Palette.textPrimary,
      ),
      textTheme: AppType.textTheme,
      extensions: [game],
    );
```
