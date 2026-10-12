# Ticket 05.5: Battle Stage (Dice Duel Presentation)

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`, `../06-audio-and-juice/02-dice-roll-animation.md`, `../06-audio-and-juice/06-juice-choreographer.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §3, §7, §8
- **Target Path**: `packages/client_flutter/lib/ui/battle/` (`battle_stage.dart`, `battle_tier.dart`, `battle_timeline.dart`, `score_counter.dart`)

> Replaces the former "BattleDialog & Outcome Modal". A blocking modal for *every* battle kills pacing (AI turns can
> contain 20+ attacks). Instead, battles are presented in **three tiers** — drama only where it matters.

## Battle Tiers
| Tier | When | Presentation | Budget @ normal speed |
|---|---|---|---|
| **T0 Inline** | AI vs AI, not visible under fog → skip; visible → inline | Dice "pop" above both territories (mini ceramic dice, 9 dp), totals float up, conquest pulse | 550 ms |
| **T1 Stage** | Human attacks or is attacked (default case) | Glass **Battle Stage strip** slides up from the bottom (≈ 30% height), camera punches in on the two tiles above it | 1.4–1.9 s |
| **T2 Clutch** | T1 *and* (`|odds − 0.5| ≤ 0.15` *or* both sides ≥ 7 dice *or* Charge/Shield involved *or* elimination-deciding) | Full-screen dim, letterbox bars, slow-mo settle on the deciding die, impact + particles | 2.4–3.0 s |

`GameSpeed.fast` halves all budgets; `instant` → T0 without tumble (result only). **Tap / click / Space anywhere skips to the result** at any time. Setting "Battle presentation: Cinematic / Standard / Minimal" lets players cap the max tier.

## T1/T2 Stage Layout
```
┌──────────────────────── Battle Stage (glass, e4) ───────────────────────┐
│  ◆ COBALT  · Ridge                              ▲ ROSE · Fort Hill       │
│  [⚄][⚂][⚅][⚀][⚃]  ⚡+2: [⚅][⚁]          vs        [⚃][⚄][⚀]  🛡+3       │
│        27  ← displayL rolling counter                 15 + 3 = 18        │
│  ───────────── tug-of-war bar (attacker color ◀━━━━━┿━━▶ defender) ─────── │
└──────────────────────────────────────────────────────────────────────────┘
```
- Dice use the same ceramic sprites as the board (04.4 atlas), rendered larger (28 dp).
- A **tug-of-war bar** between columns shifts live as running totals change — the most readable suspense device.

## Timeline (normal speed, T1; T2 deltas in brackets)
| t (ms) | Event |
|---|---|
| 0 | Camera `focusOn(both tiles)` zoom 1.18 (`gentle`); stage slides up (`medium`, `easeOutCubic`) [T2: + dim 0→60%, letterbox 0→28 dp] |
| 120 | **Charge**: two extra dice fall in from top with lightning crack glyph + `chargeZap` sfx |
| 160 | All dice start tumbling (06.2), `diceRoll` loop sfx |
| 520 | Dice settle **interleaved** A1, D1, A2, D2 … every 70 ms [T2: 90 ms]; each settle = `diceImpact` + selection haptic (06.6 sync); running counters tick up (`settle` curve) |
| last die | [T2 only: if `|runningA − runningD| ≤ 3` before the last die → **slow-mo**: time scale 0.3 for that die, heartbeat sfx, low-pass on music, 1.04× zoom creep] |
| +80 | **Shield**: hex shield slams onto defender total (scale 1.4→1, `easeOutBack`), `+3` added, `shieldClang` sfx |
| +140 | Verdict: winner total scales 1→1.25→1 (`elastic`), loser total dims + shakes 3 dp. Tug bar snaps to winner side |
| +200 | **Win**: stamp "CONQUERED" in attacker color (`elastic`), sparks burst from the tile on the map (06.3), screen-impact (06.3) · **Loss**: "REPELLED", defender shield ripple, `defeatThud`, attacker tile cracks briefly |
| +600 | Stage slides down, camera resets, conquest dice hop (06.3) plays on the map |

## Tasks
- [ ] `BattleTierResolver.resolve(BattleResult, context) → BattleTier` (pure, unit-tested against the table above).
- [ ] `BattleTimeline` built on the `JuiceChoreographer` (06.6): one `AnimationController` + `TimeDilation` value, all cues scheduled on its timeline (no chained `Future.delayed`).
- [ ] `BattleStage` widget + `ScoreCounter` (tabular rolling digits) + `TugOfWarBar` (`CustomPainter`, glowing seam at the split point).
- [ ] T0 inline overlay painter for AI battles (reuses atlas, draws above `MapWidget`).
- [ ] Listen to `controller.battleStream`; queue battles, never overlap two stages; AI battles while a stage is shown drop to T0.
- [ ] Skip handling (tap/Space) jumps the timeline to the verdict frame and fires remaining *audio* cues collapsed into one impact.
- [ ] Semantics: announce "Attack from Ridge on Fort Hill: 27 versus 18, conquered" via `SemanticsService.announce`.

## Acceptance Criteria
- [ ] Displays all rolls, Charge and Shield modifiers and totals exactly matching the engine `BattleResult`.
- [ ] Never blocks turn flow: AI turn with 20 attacks at normal speed completes in ≤ 20 × 0.55 s when the human is not involved.
- [ ] Skip works at any timeline position without visual glitches (widget test pumps skip at 10 random offsets).
- [ ] Reduce-motion: no slow-mo, no shake, no letterbox, max T1.

## ✨ FX References
- Mockup: [battle-stage-clutch.jpg](../mockups/battle-stage-clutch.jpg)
- [FX #3 Odometer](../FX_COOKBOOK.md#3--odometer-counter) · [FX #4 Liquid Tug-of-War Bar](../FX_COOKBOOK.md#4--liquid-tug-of-war-bar) · [FX #7 Clutch Slow-Mo + Heartbeat Vignette](../FX_COOKBOOK.md#7--clutch-slow-mo--heartbeat-vignette) · [FX #8 Chromatic Stamp + Hit-Stop](../FX_COOKBOOK.md#8--chromatic-stamp--hit-stop).
