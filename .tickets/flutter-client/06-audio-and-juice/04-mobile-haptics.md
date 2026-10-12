# Ticket 06.4: Mobile Tactile Haptic Feedback

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: none
- **Target Path**: `packages/client_flutter/lib/audio/haptics.dart`

## Description
Integrate native mobile haptic feedback on supported iOS and Android devices, reinforcing tactical actions through tactile pulses.

## Tasks
- [ ] Implement `AppHaptics`:
  - `territorySelected()`: Calls `HapticFeedback.selectionClick()`.
  - `diceRolled()`: Calls `HapticFeedback.lightImpact()`.
  - `territoryConquered()`: Calls `HapticFeedback.mediumImpact()`.
  - `playerEliminated()`: Calls `HapticFeedback.heavyImpact()`.
- [ ] Add settings toggle in settings sheet to enable or disable haptic feedback.
- [ ] Gracefully no-op on platforms without haptic hardware (macOS, Windows, Linux, Web).

## Acceptance Criteria
- [ ] Haptic pulses trigger reliably on supported mobile hardware.
- [ ] Settings toggle disables haptic pulses immediately.

## 🎨 Premium Add-On — Haptic Vocabulary
- [ ] Extend `AppHaptics` with semantic methods used by the Juice Choreographer (06.6): `tap()`, `hoverTick()` (no-op on touch), `dieSettled()`, `clutchImpact()`, `conquest()`, `repelled()`, `eliminated()` (double heavy, 90 ms apart), `turnStart()`, `timerWarning()` (one light pulse per second in the last 5 s).
- [ ] Rate limit: max 1 pulse / 45 ms (merging is done in the choreographer; `AppHaptics` asserts in debug).
- [ ] Intensity setting: Off / Subtle (selection + light only) / Full.
- [ ] Optional later: richer iOS Core Haptics patterns (e.g. "rumble" during dice tumble) via a plugin behind the same interface — out of scope for v1, documented as extension point.
