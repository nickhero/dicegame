# Ticket 06.5: Audio Mocks & Animation Headless Tests

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `01-sound-effects-service.md`, `02-dice-roll-animation.md`
- **Target Path**: `packages/client_flutter/test/audio/sound_service_test.dart` and `test/ui/dice_animation_test.dart`

## Description
Write headless unit and widget tests for the audio service and animation controllers, using mocks to ensure headless CI compatibility.

## Tasks
- [ ] Implement `MockAudioPlayer` using `mocktail`.
- [ ] Test `SoundService`:
  - Verify sound playback calls corresponding audio methods.
  - Verify muting suppresses playback calls.
  - Verify volume adjustment changes audio player volume.
- [ ] Test `DiceRollAnimation`:
  - Verify animation completes in expected time bounds without unhandled exceptions.

## Acceptance Criteria
- [ ] Headless tests pass without requiring native audio hardware: `flutter test test/audio/`.

## 🎨 Premium Add-On — Visual Regression
- [ ] Golden tests (bundled fonts → deterministic) for: map tiles (idle/selected/target/focus/lite), dice stacks 1–8, Battle Stage verdict frame (win/loss, T1/T2), HUD at 390×844 and 1440×900, Game Over final layout.
- [ ] Choreographer tests from 06.6 run here as part of `flutter test test/ui/juice/`.
- [ ] Performance smoke (`integration_test`, profile mode, local only): XL map + 240 particles, assert p90 raster < 8 ms via `FrameTiming`.
