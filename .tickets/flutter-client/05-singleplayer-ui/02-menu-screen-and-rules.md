# Ticket 05.2: Main Menu Screen & Rules Dialog

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`, `../04-map-rendering/06-map-widget-tests.md`, `../02-ai-and-tactics/02-ai-decision-engine.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §1, §3, §5, §7
- **Target Path**: `packages/client_flutter/lib/ui/screens/menu_screen.dart`, `menu/living_board_backdrop.dart`, `rules_dialog.dart`

## Description
The menu is a **living war table**: a real, procedurally generated board plays itself (AI vs AI, slow pace) behind
a frosted glass menu column. First impression = the game itself, not a static splash.

## Layout
```
┌──────────────────────────────────────────────────────────┐
│  [living board — blurred σ 6, dimmed 55%, vignette]      │
│                                                          │
│   DICE WARS            ← displayHero, letter-stagger in  │
│   tactical dice conquest  ← caption, textSecondary       │
│                                                          │
│   ┌──────────────┐                                       │
│   │ ▶ Play       │  ← TactileButton primary (Cobalt)     │
│   │   Online     │  ← secondary (disabled until Ph. 07)  │
│   │   How to Play│                                       │
│   │   Settings   │                                       │
│   └──────────────┘  GlassPanel, left third (landscape)   │
│                     / bottom sheet-like (portrait)  v1.0 │
└──────────────────────────────────────────────────────────┘
```

## Tasks
- [ ] `LivingBoardBackdrop`:
  - Generate a seeded medium map (random seed per launch), 4 AI players, run `LocalAITurnRunner` headless at 1 action / 1.6 s; restart with a new seed on game over.
  - Render with the real `MapWidget` (non-interactive) inside `ImageFiltered(ImageFilter.blur(sigmaX: 6, sigmaY: 6))` + dark radial vignette; conquests still pulse (06.3) → "breathing" background.
  - Slow camera drift: `Matrix4` translate on a 40 s Lissajous path (±18 dp) + desktop pointer parallax (±10 dp, `Springs.gentle`). Disabled on reduceMotion (static frame).
  - Pause backdrop ticker when route is not current (`RouteAware`) or app backgrounded.
- [ ] Title: "DICE WARS" letters drop in staggered 40 ms each (`easeOutBack`, translateY −24 → 0, opacity), then one glossy light sweep across the title (`ShaderMask` + moving `LinearGradient`) every 8 s.
- [ ] Menu column enters with `long` duration, blur 12→0 + opacity (organic blur transition via `ImageFiltered` tween).
- [ ] Navigation:
  - "Play" → `SetupScreen` via **shared-axis blur transition**: outgoing page scales 1→0.96 + blur 0→10, incoming page scales 1.04→1 + fades in (`PageRouteBuilder`, `long`).
  - "Online" → `LobbyScreen` (disabled with "Soon" badge until phase 07).
  - "How to Play" → `RulesDialog`. "Settings" → glass bottom sheet (audio, haptics, reduce motion, graphics tier, dice counts, player patterns, confirm attacks).
- [ ] Version + build in bottom-right, `caption` / `textTertiary`.
- [ ] `RulesDialog` — interactive, not a wall of text:
  - 5 swipeable glass cards (`PageView` + dot indicator): Board & Conquest · Dice Battles · Reinforcements (LCC) · Power-Ups · Alliances.
  - Each card has a **mini live diagram** using the real painters on a 3–5 territory micro-map (e.g., card 2 replays a 4v3 battle in a loop; card 3 highlights the largest connected group growing).
  - Probability mini-table (from GAME_LOGIC.md) as a heat-mapped grid using the odds color ramp (04.5).

## Acceptance Criteria
- [ ] Backdrop costs ≤ 4 ms raster per frame on mid-range mobile; falls back to a static pre-rendered frame on `GraphicsTier.lite`.
- [ ] Clean navigation to Setup; transitions run at 60+ FPS.
- [ ] Rules explain all core mechanics with live diagrams; every card is reachable by keyboard and screen reader (`Semantics` labels).

## ✨ FX References
- [FX #1 Holo-Tilt Glass Card](../FX_COOKBOOK.md#1--holo-tilt-glass-card) for menu buttons · [FX #10 Gold Shimmer Title](../FX_COOKBOOK.md#10--gold-shimmer-title) for "DICE WARS".
