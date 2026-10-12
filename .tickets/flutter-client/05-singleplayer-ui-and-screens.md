# 05 - Singleplayer UI and Screens

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `03-game-controllers-and-state-management.md`, `04-map-rendering-custom-painter.md`
- **Target Directory**: `packages/client_flutter/lib/ui/`

## Description

Create the complete singleplayer user interface using idiomatic, declarative Flutter widgets. Build the main menu, game setup configuration screen, in-game heads-up display (HUD), battle resolution modal dialog, player status cards, and the game over victory/defeat screen. Ensure full responsiveness across mobile, tablet, and desktop layouts.

---

## Subtasks

### 05.1 Design System & Theme (`AppTheme`)
- **Files**:
  - `packages/client_flutter/lib/ui/theme/app_theme.dart`
  - `packages/client_flutter/lib/ui/theme/game_colors.dart`
  - `packages/client_flutter/lib/ui/widgets/game_button.dart`
  - `packages/client_flutter/lib/ui/widgets/game_card.dart`
- [ ] Define cohesive visual theme:
  - Dark tactical board game aesthetic (dark slate background `#1E293B`, elevated card surfaces `#334155`).
  - Distinct player colors with matching pastel/light contrast variants for labels.
  - Reusable custom widgets: `GameButton` (tactile button with bevel / press animation), `GameCard`, `GameBadge`, `SectionHeader`.

### 05.2 Main Menu Screen (`MenuScreen`)
- **Files**:
  - `packages/client_flutter/lib/ui/screens/menu_screen.dart`
  - `packages/client_flutter/lib/ui/widgets/rules_dialog.dart`
- [ ] Implement `MenuScreen`:
  - Hero title banner ("DICE WARS").
  - Primary navigation buttons: "Singleplayer Game", "Multiplayer Lobby", "How to Play", "Settings".
  - "How to Play" modal dialog explaining core rules: territory conquest, dice rolls, LCC reinforcements, alliances, and power-ups.
  - Version label in the corner.

### 05.3 Game Setup Screen (`SetupScreen`)
- **Files**:
  - `packages/client_flutter/lib/ui/screens/setup_screen.dart`
  - `packages/client_flutter/lib/ui/widgets/player_slot_configurator.dart`
  - `packages/client_flutter/lib/ui/widgets/map_preset_selector.dart`
- [ ] Build interactive setup interface:
  - **Player Slots (2–6)**:
    - Slot type toggle: Human vs AI.
    - AI Personality selector dropdown: Cautious, Balanced, Aggressive, Reckless, Expansionist, Turtle.
  - **Map Configuration**:
    - Grid type toggle: Square vs Hexagon.
    - Map size chips: Small (16-24 territories), Medium (25-36), Large (37-50), Extra Large (51-70).
    - Map shape picker with visual icons: Rectangle, Diamond, Ring, Continent, Islands.
  - **Game Modifiers**:
    - Power-ups toggle (On / Off).
    - Fog of War toggle (On / Off).
    - Diplomatic Alliances toggle (On / Off).
    - Undo option toggle (On / Off).
  - "Start Game" action button transitioning to `GameScreen`.

### 05.4 In-Game Screen & HUD Overlay (`GameScreen`)
- **Files**:
  - `packages/client_flutter/lib/ui/screens/game_screen.dart`
  - `packages/client_flutter/lib/ui/widgets/player_status_bar.dart`
  - `packages/client_flutter/lib/ui/widgets/turn_action_bar.dart`
  - `packages/client_flutter/lib/ui/widgets/in_game_event_log.dart`
- [ ] Assemble `GameScreen`:
  - **Center Canvas**: Houses `MapWidget`.
  - **Top Player Ribbon (`PlayerStatusBar`)**:
    - Shows horizontal list of active players with their color chip, name, territory count, total dice count, and turn marker.
    - Highlights active player with a pulse/glow effect.
    - Displays alliance handshake badge between allied players.
  - **Bottom Action Bar (`TurnActionBar`)**:
    - "End Turn" button (displays expected reinforcement count).
    - "Undo" button (active only when an undo snapshot is available).
    - "Surrender / Menu" button.
    - Game speed toggle button (1x, 2x, 3x).
  - **Event Log Overlay (`InGameEventLog`)**:
    - Collapsible floating ticker displaying recent game events (e.g. "Player 1 attacked Territory 4 and won!", "Player 2 was eliminated!").

### 05.5 Battle Dialog Overlay (`BattleDialog`)
- **Files**:
  - `packages/client_flutter/lib/ui/widgets/battle_dialog.dart`
- [ ] Implement battle resolution modal dialog:
  - Displays attacker side (player color, dice roll pips, Charge power-up badge if active, calculated total).
  - Displays defender side (player color, dice roll pips, Shield power-up badge if active, calculated total).
  - Highlights winning total with green accent and losing total with red accent.
  - Displays outcome banner ("VICTORY!" / "DEFEAT!").
  - Auto-dismisses after brief delay or on tap.

### 05.6 Game Over Screen (`GameOverScreen`)
- **Files**:
  - `packages/client_flutter/lib/ui/screens/game_over_screen.dart`
  - `packages/client_flutter/lib/ui/widgets/match_summary_card.dart`
- [ ] Implement end-of-game summary screen:
  - Victory / Defeat animated banner.
  - Match statistics breakdown:
    - Total turns played.
    - Total battles fought, won, and lost.
    - Total territories conquered.
    - Peak Largest Connected Component (LCC).
  - Action buttons: "Play Again" (same config), "New Game" (setup screen), "Main Menu".

### 05.7 Screen Flow & Widget Tests
- **Files**:
  - `packages/client_flutter/test/ui/screen_navigation_test.dart`
  - `packages/client_flutter/test/ui/setup_screen_test.dart`
- [ ] Test complete navigation flow from Menu -> Setup -> Game -> Game Over.
- [ ] Verify reactive UI updates when turn changes or battle events fire.

---

## Acceptance Criteria
- [ ] All screens respond fluidly to mobile portrait, mobile landscape, and desktop window resizing.
- [ ] Setup screen allows full customization of players, AI profiles, map sizes, and shapes.
- [ ] In-game HUD displays player standings and action controls clearly.
- [ ] Battle dialog accurately displays dice rolls, power-up bonuses, and battle outcome.
- [ ] Widget tests pass with `flutter test test/ui/`.
