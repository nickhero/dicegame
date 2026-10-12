# Ticket 03.2: LocalGameController Implementation

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-game-controller-interface.md`, `../02-ai-and-tactics/06-snapshot-undo-system.md`
- **Target Path**: `packages/client_flutter/lib/controllers/local_game_controller.dart`

## Description
Implement `LocalGameController` to orchestrate offline matches. Manage human move validation, attack execution, turn completion, LCC reinforcement calculation, and undo snapshots.

## Tasks
- [ ] Implement `LocalGameController` implementing `GameController`:
  - Initialize match state from setup config (`GameConfig`).
  - Track selected territory and valid attack targets (`selectedTerritoryId`, `highlightedTargetIds`).
  - `selectTerritory(int id)`: Validate selection or trigger attack if target is an adjacent valid enemy.
  - `executeAttack(int fromId, int toId)`: Push snapshot, resolve battle via `DiceBattle`, mutate state, emit battle event, check victory/defeat.
  - `endTurn()`: Compute player LCC, award reinforcement dice, distribute dice, advance turn.
  - `undo()`: Revert to previous snapshot if available.
  - `surrender()`: Mark human player eliminated and trigger match conclusion.
- [ ] Connect with `LocalAITurnRunner` for AI turns.

## Acceptance Criteria
- [ ] `LocalGameController` manages match state from setup to game over without errors.
- [ ] Territory selection and attack validation work accurately.
