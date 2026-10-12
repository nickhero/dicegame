# Ticket 04.4: Stacked Dice & Power-Up Painter

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `03-layered-map-painter.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/dice_stack_painter.dart`

## Description
Render stacked dice and power-up icons on territory visual centroids. Use 2.5D isometric stacking or layered tiles with clear pips and numerical count badges for immediate readability.

## Tasks
- [ ] Implement `DiceStackPainter`:
  - Calculate visual centroid position for each territory.
  - Draw 1 to 8 dice using stacked isometric dice tiles or rounded rectangular blocks with high-contrast pips.
  - Use offset stacking (each die offset slightly upward by -3 to -4 dp) to give physical visual height representing army strength.
  - Draw numerical count badge overlay for mobile readability.
- [ ] Render Power-Up Badges:
  - Draw power-up badge icons (`🛡️` Shield, `⚡` Charge, `🏰` Fortify, `🎲` Reinforce) beside the dice stack when present on a territory.

## Acceptance Criteria
- [ ] Dice counts from 1 to 8 are immediately distinguishable at a glance.
- [ ] Power-up badges are clearly visible without obscuring the dice stack.
