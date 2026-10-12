# Ticket 05.6: Game Over Screen — Cinematic End Card

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`, `../03-controllers/06-match-timeline-recorder.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §2.3, §3, §7
- **Target Path**: `packages/client_flutter/lib/ui/screens/game_over_screen.dart`, `game_over/` (`territory_graph.dart`, `medal.dart`, `stat_tile.dart`)

## Description
A cinematic end card: the final board freezes and recedes, the winner's color floods the scene, then a match
graph tells the story of the game and medals are awarded one by one.

## Choreography
| t (ms) | Beat |
|---|---|
| 0 | Last conquest finishes; board desaturates except the winner's tiles; camera slowly zooms out (`settle`, 1.2 s) |
| 400 | Board blurs (σ 0→14) and dims; winner color radial bloom from the winner's largest region |
| 900 | "VICTORY" / "DEFEAT" (`displayHero`) letters drop in (40 ms stagger, `easeOutBack`); Victory: gold-to-player-color shimmer `ShaderMask`; Defeat: cold desaturated, slight downward drift |
| 1300 | Winner card (sigil avatar 96 dp, name, ramp gradient rim) rises from below (`Springs.gentle`) |
| 1700 | **Territory graph** draws in left→right over 1.4 s |
| 3100 | Medals pop one by one (250 ms stagger) |
| 3800 | Stat tiles + actions fade in |

Victory adds a 2.5 s confetti burst in the winner's ramp colors (06.3 particle system, ≤ 160 particles, ≤ 40 on lite).

## Tasks
- [ ] **TerritoryGraph** (`CustomPainter`):
  - Data: `MatchTimeline.territoriesPerRound[player][round]` (Ticket 03.6).
  - Smooth stacked-area or line chart (Catmull-Rom → cubic Bézier), one line per player in ramp `base`, 2.5 dp, with `glow` underglow (`MaskFilter.blur(outer, 4)`); eliminated players' lines end with a small ✕ in their sigil.
  - Reveal via `PathMetrics.extractPath(0, length * t)` animated with `AppCurves.settle`.
  - Key moments annotated with tiny markers (biggest swing, eliminations); scrub with finger/mouse to see per-round values in a glass tooltip.
- [ ] **Medals** (computed from timeline + stats, show max 4):
  - *Warlord* (most conquests), *Iron Wall* (most successful defenses), *Gambler* (won the battle with the lowest odds — show the %), *David* (won with 1–2 dice vs 7–8), *Blitz* (win in < 10 turns), *Empire* (peak LCC).
  - Medal = ceramic disc with glyph; pops `elastic` (scale 0→1, rotateY 180°→0 via `Matrix4.rotationY`) with a specular sweep + `medalChime` and `lightImpact`.
- [ ] **Stat tiles** (rolling counters): turns played, attacks (won/lost as a split bar), territories conquered, peak LCC, best roll.
- [ ] Actions: "Play Again" (same config, new seed — primary), "Rematch Same Map" (same seed), "New Match" → Setup, "Main Menu".
- [ ] Achievements unlocked this match (if implemented) slide in as toasts after medals.

## Acceptance Criteria
- [ ] Displays accurate final statistics and a graph consistent with the recorded timeline.
- [ ] Entire choreography skippable by tap (jumps to final layout).
- [ ] Reduce-motion: no confetti, graph appears instantly, medals fade.
- [ ] "Play Again" and "Main Menu" work; golden test of the final (post-animation) layout.

## ✨ FX References
- Mockup: [game-over-victory.jpg](../mockups/game-over-victory.jpg)
- [FX #10 Gold Shimmer Title](../FX_COOKBOOK.md#10--gold-shimmer-title) · [FX #11 Graph Draw-In](../FX_COOKBOOK.md#11--graph-draw-in-with-comet-head) · [FX #12 Medal Flip](../FX_COOKBOOK.md#12--medal-flip-with-specular) · [FX #3 Odometer](../FX_COOKBOOK.md#3--odometer-counter).
