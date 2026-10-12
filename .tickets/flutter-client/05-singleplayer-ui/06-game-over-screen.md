# Ticket 05.6: Game Over Screen & Match Summary

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/screens/game_over_screen.dart`

## Description
Build the match conclusion screen displayed upon victory or complete player elimination. Present comprehensive post-match statistics and replay/navigation actions.

## Tasks
- [ ] Implement `GameOverScreen`:
  - Victory / Defeat header with celebratory animation.
  - Winner announcement card (winner name, player color, avatar).
  - Match statistics breakdown:
    - Total turns played.
    - Total attacks initiated, won, and lost.
    - Total territories conquered.
    - Peak Largest Connected Component (LCC).
  - Navigation actions:
    - "Play Again": Re-starts new match with identical setup configuration.
    - "New Match": Navigates back to `SetupScreen`.
    - "Main Menu": Navigates to `MenuScreen`.

## Acceptance Criteria
- [ ] Displays accurate final match statistics.
- [ ] "Play Again" and "Main Menu" actions function smoothly.
