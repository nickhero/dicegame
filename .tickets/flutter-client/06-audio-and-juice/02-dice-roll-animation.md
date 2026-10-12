# Ticket 06.2: Animated Dice Tumbling Sequence

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../05-singleplayer-ui/05-battle-dialog-modal.md`
- **Target Path**: `packages/client_flutter/lib/ui/animations/dice_roll_animation.dart`

## Description
Create an animated 2D tumbling dice widget in the battle dialog using Flutter's `AnimationController`. Dice bounce, rotate, and cycle through random faces before settling on their final rolled scores.

## Tasks
- [ ] Implement `DiceRollAnimation`:
  - 300–400ms tumbling phase: dice rotate with slight vertical bounce and cycle randomized pips.
  - Settle phase: dice stop one by one with a snap to their actual rolled values.
  - Pacing scales with selected `GameSpeed`:
    - `normal`: 350ms duration.
    - `fast`: 150ms quick tumble.
    - `instant`: 0ms (no tumble animation).

## Acceptance Criteria
- [ ] Dice tumble smoothly without dropping frames.
- [ ] Final settle displays the authoritative rolled values matching the engine result.
