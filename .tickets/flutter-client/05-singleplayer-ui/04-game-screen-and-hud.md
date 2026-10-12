# Ticket 05.4: In-Game Screen & HUD Overlay

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `../04-map-rendering/06-map-widget-tests.md`, `01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/screens/game_screen.dart` and `hud_overlay.dart`

## Description
Assemble the main in-game screen layout: top player ribbon showing territory and dice metrics, center map canvas, bottom turn action controls, and in-game event log ticker.

## Tasks
- [ ] Implement `PlayerStatusBar`:
  - Horizontal scrollable list or row of player cards.
  - Displays: Player color chip, name, territory count, total dice count.
  - Active turn player is highlighted with glow/pulse border.
  - Displays alliance handshake icon between allied players.
  - Strike-through / dimmed appearance for eliminated players.
- [ ] Implement `TurnActionBar`:
  - "End Turn" button with projected reinforcement count badge (`+N`).
  - "Undo" button (enabled only when undo state is available).
  - "Surrender / Leave" button.
  - Game speed toggle button (1x / 2x / 3x).
- [ ] Implement `InGameEventLog`:
  - Collapsible floating banner or ticker showing the last 3 battle results or announcements.
- [ ] Connect with `MapWidget` in screen body.

## Acceptance Criteria
- [ ] HUD displays all match information clearly without obscuring the board.
- [ ] Responsive layout adapts gracefully between portrait and landscape orientations.
