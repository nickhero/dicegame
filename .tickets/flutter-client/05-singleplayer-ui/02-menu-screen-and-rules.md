# Ticket 05.2: Main Menu Screen & Rules Dialog

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/screens/menu_screen.dart` and `rules_dialog.dart`

## Description
Build the main landing screen and "How to Play" interactive rules dialog.

## Tasks
- [ ] Implement `MenuScreen`:
  - Animated title header ("DICE WARS").
  - Navigation actions:
    - "Singleplayer" -> Navigates to `SetupScreen`.
    - "Multiplayer" -> Navigates to `LobbyScreen` (disabled until phase 07).
    - "How to Play" -> Opens `RulesDialog`.
    - "Settings" -> Audio & haptics settings sheet.
  - Display client version in corner.
- [ ] Implement `RulesDialog`:
  - Tabbed or scrollable guide explaining:
    - Board & Territory conquest.
    - Dice rolls and tie-breakers.
    - Turn end reinforcement calculation (LCC).
    - Power-ups (Shield, Charge, Fortify, Reinforce).
    - Alliances & non-aggression pacts.

## Acceptance Criteria
- [ ] Clean navigation to setup screen.
- [ ] Rules dialog explains all core mechanics with clear illustrations/diagrams.
