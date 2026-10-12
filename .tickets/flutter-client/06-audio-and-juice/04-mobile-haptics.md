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
