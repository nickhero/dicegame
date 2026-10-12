# Ticket 05.4: In-Game Screen & Floating Glass HUD

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `../04-map-rendering/06-map-widget-tests.md`, `../04-map-rendering/02-viewport-and-autofit.md`, `01-app-theme-and-design-system.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §4, §5, §5.2, §7
- **Target Path**: `packages/client_flutter/lib/ui/screens/game_screen.dart`, `hud/` (`player_ribbon.dart`, `end_turn_orb.dart`, `event_toasts.dart`, `territory_inspector.dart`, `hud_layout.dart`)

## Description
**The map is the screen.** The HUD consists of small floating glass islands at the edges that together occupy
**≤ 10% of the viewport** in the idle state. No full-width bars. Everything else is the tactical board.

## Layout ("Floating Glass")
```
Landscape / Desktop                               Portrait
┌───────────────────────────────────────────┐     ┌───────────────────┐
│ ◆12 ▲9 ●7 ■4  ← ribbon (top-left)     ⚙ ≡ │     │ ◆12 ▲9 ●7 ■4   ⚙ │
│                                           │     │                   │
│                                           │     │                   │
│              TACTICAL MAP                 │     │    TACTICAL MAP   │
│                                           │     │                   │
│ ▸ Rose took Ridge (5v3)  ← toasts         │     │ ▸ toasts          │
│                     [⟲] ( END TURN +6 ) [2×]│     │ [⟲] (END +6) [2×] │
└───────────────────────────────────────────┘     └───────────────────┘
```
All islands are `GlassPanel`s inside one `BackdropGroup` (DS §5.2). `HudLayout` measures them and publishes
`EdgeInsets occlusion` to `MapViewport.fit()` (04.2) so no territory is hidden.

## Tasks
### Player Ribbon (top-left)
- [ ] Compact pill per player: `PlayerSigilAvatar` (24 dp) + territory count (`AppType.stat`). Total dice shown on hover / long-press.
- [ ] **Active player** pill expands (`Springs.snappy`) to show name + dice total, gets a breathing ring in ramp `glow` (2.2 s, opacity .35↔.8) and the ribbon background picks up a 6% tint of the active color.
- [ ] Turn change: the ring "travels" from the previous to the next pill (animated `Rect` lerp of the ring, `medium`, `settle`).
- [ ] Alliances: allied pills are joined by a thin seam with the interlocked-rings glyph.
- [ ] Elimination: pill desaturates, cracks (one-shot crack path animation 300 ms), shrinks to sigil-only and moves to the end.
- [ ] Rank change: pills reorder by territory count with `AnimatedList`-style FLIP animation.

### End-Turn Orb (bottom-right / bottom-center portrait)
- [ ] 64 dp circular `TactileButton` in the human player's ramp, ceramic gradient + specular, label "END TURN" (`label`) and a reinforcement badge `+N` (rolling counter; N = projected LCC reinforcements).
- [ ] **Turn timer ring** (multiplayer, optional singleplayer): `CustomPaint` arc around the orb, `accent` → `warning` at 25% → `defeat` at 10% with a heartbeat pulse + tick sound in the last 5 s.
- [ ] **Idle nudge**: if the player has no profitable attack left (engine helper: no target with odds ≥ 50%) the orb gently glows every 4 s — never auto-ends.
- [ ] While AI turns run: orb collapses to a small glass "Rose is thinking…" chip with three animated dots; human controls disabled.
- [ ] Secondary mini-buttons beside it (40 dp glass): Undo (only when available; hidden otherwise, not just disabled), Speed `1× / 2× / 3×` (`SegmentedPill` in a popover on mobile).
- [ ] Surrender/Leave lives in the ≡ menu (top-right), with confirmation dialog — never next to End Turn (misclick prevention).

### Event Toasts (bottom-left)
- [ ] Stack of max 3 glass toasts, newest on bottom, each auto-fades after 3.5 s (`exit` curve, slide −8 dp). Format: sigil · verb · territory · score (`▲ Rose took Ridge · 5v3`).
- [ ] Tapping a toast pans the camera to the territory (`CameraController.focusOn`).
- [ ] Important events (elimination, alliance formed/broken) use a wide center **banner** instead (displayM, 1.6 s, ribbon-colored underline sweep).

### Territory Inspector (contextual)
- [ ] When a territory is selected on mobile, a slim glass card appears above the bottom controls: owner, dice, power-up with a "Use" button for Fortify / Reinforce (manual power-ups). Desktop shows this as the hover tooltip (04.5) instead.

### Turn start ceremony
- [ ] Human turn start: thin full-width light sweep in the player color across the top edge (400 ms) + `turnBell` + `HapticFeedback.lightImpact` — and reinforcement dice "rain" for the previous turn plays first (06.3).

## Acceptance Criteria
- [ ] Idle HUD footprint ≤ 10% of the viewport area at 390×844 and 1440×900 (widget test measures `RenderBox` sizes).
- [ ] No territory centroid lies under a HUD island at any supported aspect ratio (test with 50 generated maps).
- [ ] Portrait ↔ landscape switch re-lays out without jumps (islands animate to new anchors).
- [ ] All HUD controls ≥ 44 dp touch targets with `Semantics` labels; keyboard: `Space`/`Enter` = End Turn, `Z` = Undo, `1/2/3` = speed, `Esc` = deselect.

## ✨ FX References
- Mockup: [ingame-hud.jpg](../mockups/ingame-hud.jpg)
- [FX #2 Light-Sweep Ring](../FX_COOKBOOK.md#2--light-sweep-ring) (active player, timer ring) · [FX #3 Odometer](../FX_COOKBOOK.md#3--odometer-counter) (stats, +N badge) · [FX #9 Turn Hand-off Color Wash](../FX_COOKBOOK.md#9--turn-hand-off-color-wash) · Bonus: magnetic orb, elimination crack, toast swipe-away.
