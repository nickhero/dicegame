# Ticket 06.6: Juice Choreographer (Audio · Visual · Haptic Sync)

- **Status**: pending
- **Priority**: 🟡 High (required by 05.5, 06.2, 06.3)
- **Depends on**: `01-sound-effects-service.md`, `04-mobile-haptics.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §7, §8
- **Target Path**: `packages/client_flutter/lib/ui/juice/` (`juice_choreographer.dart`, `cue.dart`, `latency_profile.dart`)
- **Test Path**: `packages/client_flutter/test/ui/juice/juice_choreographer_test.dart`

## Description
A single timeline that schedules **visual frames, audio samples and haptic pulses** so they land together.
Without it, `Future.delayed` chains drift, audio output latency (esp. Android) makes impacts feel mushy, and
speed/skip/slow-mo cannot be applied consistently.

## Design
- Driven by a `Ticker`; timeline time `τ` advances by `frameDelta × timeScale × motionScale`. Slow-mo = lower `timeScale`; skip = jump `τ`.
- A `Cue` has `{double at (ms, timeline), CueKind kind, payload}`; kinds: `visual`, `audio(Sfx, volume, pitch)`, `haptic(HapticKind)`.
- **Latency compensation** (DS §8): audio cues fire at `at − audioPreFire`, haptic at `at − hapticPreFire`, so *perceived* sync = visual frame. Target: audio lands 0–15 ms after the visual impact (inside the ITU-R BT.1359 tolerance of +45 / −125 ms).
- Pre-fire values come from `LatencyProfile.forPlatform()`; Android value is calibratable in Settings › Audio › "Sync calibration" (tap along to a ticking die, store median offset).
- Cues with `at` in the past after a skip: audio collapsed into one "summary" impact, haptics dropped, visuals jump to end state.

```dart
final tl = choreographer.timeline(id: 'battle-$battleId', timeScale: 1.0)
  ..visual(0,   () => stage.show())
  ..audio(160,  Sfx.diceRollLoop)
  ..forEachSettle(dice, start: 520, step: 70, (i, at) => tl
      ..visual(at, () => tray.settle(i))
      ..audio(at, Sfx.diceImpact, pitch: 1 + i * .02)
      ..haptic(at, HapticKind.selection))
  ..visual(verdictAt, () => stage.verdict())
  ..audio(verdictAt + 8, won ? Sfx.victoryChime : Sfx.defeatThud)   // +8 ms: lands just after the stamp
  ..haptic(verdictAt, won ? HapticKind.medium : HapticKind.light);
await tl.play();
```

## Signature Choreographies (normal speed)
| Moment | Visual frame (τ) | Audio (perceived) | Haptic |
|---|---|---|---|
| Die settles | contact frame | `diceImpact` +5 ms | `selectionClick` @ τ |
| Clutch slow-mo die | contact frame (0.3×) | `diceImpactHeavy` +10 ms, music low-pass | `mediumImpact` @ τ |
| Conquest stamp | stamp scale peak | `victoryChime` +8 ms | `mediumImpact` @ τ |
| Repelled | shield ripple start | `defeatThud` +5 ms | `lightImpact` @ τ |
| Elimination | crack frame | `elimination` +0 ms | `heavyImpact` @ τ, second `heavyImpact` @ τ+90 |
| Reinforcement die lands | contact frame | `tick` (pitch ↑) +5 ms | every 3rd die `selectionClick` (avoid buzz) |
| Button press | press-down frame | `click` +0 ms | `selectionClick` @ τ |

**Haptic rate limit**: max 1 pulse / 45 ms; excess pulses are merged (prevents "buzzing" on fast speed).

## Tasks
- [ ] Implement `JuiceChoreographer`, `Timeline`, `Cue`, `LatencyProfile`.
- [ ] Integrate `timeScale`, `MotionScale`, reduceMotion (drop visual-only flourish cues tagged `flourish`).
- [ ] Haptic rate limiter + audio voice limiter (max 6 concurrent `diceImpact`).
- [ ] Sync calibration UI in Settings.
- [ ] Tests with `FakeAsync`/`TestVSync`: cue order, pre-fire offsets per platform, skip collapse, slow-mo stretching, rate limiting.

## Acceptance Criteria
- [ ] All battle/conquest juice in 05.5, 06.2, 06.3 is scheduled through the choreographer (no `Future.delayed` for juice — grep test).
- [ ] Unit tests prove audio cue dispatch time = visual time − preFire ± 1 frame.
- [ ] Skip at any point leaves no dangling cues.
