# Ticket 06.2: Ceramic Dice Tumbling Sequence

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../04-map-rendering/04-dice-stack-painter.md`, `06-juice-choreographer.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §7
- **Target Path**: `packages/client_flutter/lib/ui/animations/dice_roll_animation.dart`

## Description
Dice in the Battle Stage tumble as **pseudo-3D ceramic cubes** (not flat squares cycling numbers): they are tossed,
rotate in 3D, bounce with damped physics and settle on the authoritative value — one by one, driven by the
battle timeline (05.5).

## Motion Model (per die)
- **Toss**: start 40 dp above rest, random lateral offset ±12 dp, initial angular velocity (rx, ry, rz) seeded from `battleId ^ dieIndex` (deterministic for tests and replays).
- **Tumble** (≈ 360 ms @ normal): rotation integrated per frame with drag; the visible top face swaps to a random face each time the cube passes a 90° boundary (so face changes coincide with the visible "roll", not on a timer).
- **Bounce**: vertical position from a `GravitySimulation` + restitution 0.38, max 2 bounces; each floor contact = small `diceImpact` (volume ∝ impact velocity, pitch ±6% random).
- **Settle**: final 120 ms snaps the rotation to the face showing the rolled value using `Springs.bouncy` (overshoot ≈ 6°), contact shadow tightens (blur 6→2, opacity .25→.45).
- **Settled glow**: the die face flashes `light` 0→40%→0 over 180 ms.

```dart
// Pseudo-3D cube render: three visible faces through a Matrix4.
Widget build(BuildContext context) => Transform(
  alignment: Alignment.center,
  transform: Matrix4.identity()
    ..setEntry(3, 2, 0.002)
    ..translate(_x.value, _y.value)
    ..rotateX(_rx.value)
    ..rotateY(_ry.value)
    ..rotateZ(_rz.value),
  child: CeramicDieFace(value: _visibleFace, ramp: ramp),   // sprite from DiceSpriteAtlas
);
```
For the full 3-face look, compose `Stack` of three faces each with its own `Matrix4` (front, top, side) and z-sort by the transformed normal; `GraphicsTier.lite` uses a single face with 2D rotation only.

## Tasks
- [ ] Implement `DiceRollAnimation` (single die) and `DiceTray` (column of up to 10 dice incl. Charge extras).
- [ ] Expose `Future<void> settle(int value, {double timeScale = 1})` used by `BattleTimeline` (05.5) for interleaved settling and slow-mo.
- [ ] Emit `onImpact(double velocity)` and `onSettle()` callbacks → `JuiceChoreographer` (audio/haptic sync).
- [ ] Pacing via `MotionScale`: normal 1.0 (360 ms tumble), fast 0.5 (180 ms), instant 0 (render final faces immediately, single impact sound).
- [ ] Deterministic seeding for golden/replay tests.

## Acceptance Criteria
- [ ] No dropped frames with 18 dice tumbling simultaneously (8 + 2 Charge vs 8) on mid-range mobile.
- [ ] Final faces always equal the authoritative `BattleResult` rolls (widget test).
- [ ] Same seed → identical animation frames (golden test at fixed timestamps).
