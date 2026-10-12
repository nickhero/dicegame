# Ticket 01.6: Game Rules & Turn Cycle Engine

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `04-map-shapes-and-generator.md`, `05-dice-battle-resolution.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/game_rules.dart`
- **Test Path**: `packages/client_flutter/test/game/game_rules_test.dart`

## Description
Port the core game rules, action validation, attack execution, turn completion, LCC reinforcement calculation, and win/loss condition evaluation.

## Tasks
- [ ] Implement `canAttack(GameState state, int fromTerritoryId, int toTerritoryId)`:
  - Validates:
    - `fromTerritory` is owned by `state.currentPlayerIndex`.
    - `toTerritory` is owned by a different player (enemy or neutral).
    - `fromTerritory` has `diceCount > 1`.
    - `fromTerritory` and `toTerritory` are adjacent neighbors.
    - No active diplomatic alliance exists between the two players.
- [ ] Implement `executeAttack(GameState state, int fromTerritoryId, int toTerritoryId, BattleResult result)`:
  - Mutates territory ownership and dice counts according to `BattleResult`.
  - Checks if defender is eliminated from the game (owns 0 territories).
  - Updates `isAlive` flag on eliminated players.
- [ ] Implement `endTurn(GameState state, SeededRandom random)`:
  - Computes player's Largest Connected Component (LCC).
  - Reinforcement dice earned = `lccSize`.
  - Distributes reinforcement dice randomly among player's owned territories that have `< 8` dice.
  - If all territories reach 8 dice, surplus dice are stored in player's reserve (if enabled) or discarded.
  - Advances `currentPlayerIndex` to the next living player.
  - Increments `turnNumber` when wrapping back to player 0.
- [ ] Implement `checkGameEnd(GameState state)`:
  - Returns winner index if exactly 1 player remains alive; returns null if game is ongoing.
- [ ] Port unit tests from `packages/shared/tests/game/GameRules.test.ts`.

## Acceptance Criteria
- [ ] Attack validation accurately enforces all boundary and rule conditions.
- [ ] LCC reinforcement distribution correctly caps territories at 8 dice.
- [ ] Player elimination and match victory are accurately detected.
- [ ] Tests pass cleanly with `flutter test test/game/game_rules_test.dart`.
