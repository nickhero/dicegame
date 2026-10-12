# Ticket 05.3: Match Setup Screen & Configurator

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/screens/setup_screen.dart` and `player_slot_configurator.dart`

## Description
Build the comprehensive match setup screen allowing full customization of players (2–6), AI personalities, map shapes, grid types, and game modifiers.

## Tasks
- [ ] Implement player slot list (2 to 6 slots):
  - Slot type toggle: Human vs AI.
  - Dropdown selector for AI personality: Cautious, Balanced, Aggressive, Reckless, Expansionist, Turtle.
- [ ] Implement map configuration:
  - Grid style selector: Square vs Hexagon.
  - Map size selector: Small, Medium, Large, Extra Large.
  - Map shape picker with visual shape previews: Rectangle, Diamond, Ring, Continent, Islands.
- [ ] Implement game modifier toggles:
  - Power-ups (On/Off).
  - Fog of War (On/Off).
  - Alliances (On/Off).
  - Undo allowed (On/Off).
- [ ] "Start Match" action button: gathers configuration, creates `LocalGameController`, and pushes `GameScreen`.

## Acceptance Criteria
- [ ] Setup screen allows complete customization matching the TypeScript feature set.
- [ ] Starts match cleanly and passes config to `LocalGameController`.
