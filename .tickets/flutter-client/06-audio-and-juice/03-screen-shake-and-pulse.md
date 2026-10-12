# Ticket 06.3: Screen Shake & Conquest Visual Juice

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../04-map-rendering/03-layered-map-painter.md`
- **Target Path**: `packages/client_flutter/lib/ui/animations/screen_shake.dart` and `conquest_pulse.dart`

## Description
Add dynamic visual punch ("juice"): screen shake on heavy battles and expanding color wave pulses across newly conquered territories.

## Tasks
- [ ] Implement `ScreenShake`:
  - Translates child widget by a randomized offset (2–5 pixels) decaying over 200ms using damped harmonic motion.
  - Triggered on high-stakes battles (e.g. 6+ attacking dice vs 6+ defending dice).
- [ ] Implement `ConquestPulse`:
  - Animates a radial color wave or brightness flash over a captured territory polygon before settling into the conqueror's permanent color fill.

## Acceptance Criteria
- [ ] Shake feels snappy and enhances drama without causing motion sickness.
- [ ] Territory pulse clearly signals successful conquest.
