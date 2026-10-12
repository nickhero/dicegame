# Ticket 05.5: Battle Dialog & Outcome Modal

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/widgets/battle_dialog.dart`

## Description
Create the battle outcome modal dialog that displays attacking vs defending dice rolls, power-up bonuses, calculated totals, and victory/defeat outcome banners.

## Tasks
- [ ] Implement `BattleDialog`:
  - Attacker column: Player name/color, rolled dice pips, Charge bonus badge (+2 dice), total score.
  - Defender column: Player name/color, rolled dice pips, Shield bonus badge (+3 DEF), total score.
  - Highlight higher total in green, lower in red.
  - Outcome banner: "VICTORY! Territory Conquered" vs "DEFEAT! Attack Repelled".
  - Auto-dismisses after 1.2s or on tap anywhere.
- [ ] Listen to `controller.battleStream` and present dialog over game canvas.

## Acceptance Criteria
- [ ] Displays all rolls and power-up modifiers accurately.
- [ ] Auto-dismisses smoothly and does not block subsequent turn actions.
