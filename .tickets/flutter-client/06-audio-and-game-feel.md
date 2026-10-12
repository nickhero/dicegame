# 06 - Audio, Battle Animations and Game Juice

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `04-map-rendering-custom-painter.md`, `05-singleplayer-ui-and-screens.md`
- **Target Directory**: `packages/client_flutter/lib/audio/` and `packages/client_flutter/lib/ui/animations/`

## Description

Elevate the game feel and player engagement by adding tactile audiovisual polish ("game juice"): snappy sound effects, animated dice tumbling sequences in the battle dialog, subtle screen shake on high-stakes rolls, conquest territory flash animations, and haptic feedback on mobile devices.

---

## Subtasks

### 06.1 Sound Effects Engine & Asset Management
- **Files**:
  - `packages/client_flutter/lib/audio/sound_service.dart`
  - `packages/client_flutter/lib/audio/sound_effects.dart`
  - `packages/client_flutter/assets/audio/...`
- [ ] Implement `SoundService`:
  - Manage audio playback using `audioplayers` with preloaded sound pools for low latency.
  - Sound cues:
    - `dice_roll`: Rattling dice shake sound.
    - `dice_slam`: Impact sound when dice settle.
    - `victory_fanfare`: Short uplifting chime when conquering a territory.
    - `defeat_thud`: Low thud when an attack fails.
    - `turn_bell`: Gentle chime when turn passes to human player.
    - `button_click`: Subtle tactile click on UI button taps.
    - `elimination`: Dramatic sound cue when a player is completely wiped out.
  - Volume control and mute toggle saved to `shared_preferences`.

### 06.2 Animated Dice Tumbling in Battle Dialog
- **Files**:
  - `packages/client_flutter/lib/ui/animations/dice_roll_animation.dart`
- [ ] Implement animated dice sequence using Flutter `AnimationController`:
  - Initial rolling phase (300–400ms): dice rapidly cycle through random pip faces with slight rotation and bounce.
  - Settle phase: dice stop one by one with a snap to their final rolled values.
  - Total duration respects `GameSpeed` setting (instant skips animation, fast runs at 150ms).

### 06.3 Board Screen Shake & Conquest Juice
- **Files**:
  - `packages/client_flutter/lib/ui/animations/screen_shake.dart`
  - `packages/client_flutter/lib/ui/animations/conquest_pulse.dart`
- [ ] Implement subtle screen shake:
  - Trigger short translational shake (offset of 3–6 pixels decaying over 200ms) on high-stakes battles (e.g. battles involving 6+ attacking dice vs 6+ defending dice).
- [ ] Implement conquest visual pulse:
  - When a territory is conquered, trigger a brief expanding color wave or brightness flash over the conquered territory polygon before resetting to the new owner's color.

### 06.4 Mobile Haptic Feedback
- **Files**:
  - `packages/client_flutter/lib/audio/haptics.dart`
- [ ] Integrate device haptics:
  - `HapticFeedback.selectionClick()` on territory selection.
  - `HapticFeedback.lightImpact()` on dice rolling.
  - `HapticFeedback.mediumImpact()` on successful territory conquest.
  - `HapticFeedback.heavyImpact()` on player elimination.
  - Toggle setting to enable/disable haptics in settings menu.

### 06.5 Unit Tests & Audio Mocks
- **Files**:
  - `packages/client_flutter/test/audio/sound_service_test.dart`
- [ ] Verify `SoundService` handles mute and volume changes gracefully.
- [ ] Verify animations run and complete without memory leaks in headless tests.

---

## Acceptance Criteria
- [ ] Sound effects trigger accurately with zero audio stutter or lag.
- [ ] Mute and volume sliders work and persist across app restarts.
- [ ] Dice rolling animations add tangible drama to battles without feeling sluggish.
- [ ] High-stakes battles feature subtle screen shake and haptic feedback on supported mobile devices.
