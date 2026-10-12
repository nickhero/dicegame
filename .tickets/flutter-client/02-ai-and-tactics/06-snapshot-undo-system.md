# Ticket 02.6: Game State Snapshot & Undo System

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/06-game-rules-and-turn-cycle.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/game_state_snapshot.dart`
- **Test Path**: `packages/client_flutter/test/game/game_state_snapshot_test.dart`

## Description
Port the immutable game state snapshotting system. Enable deep cloning of board state, player states, turn counters, and random seeds to support single-step or multi-step undo functionality during human turns in local matches.

## Tasks
- [ ] Implement `GameStateSnapshot` class:
  - Deep clone `GameState` including all territories, dice counts, player objects, and seeds.
- [ ] Implement snapshot stack management:
  - Push snapshot before executing an attack during a human turn.
  - Clear stack when turn ends or changes to AI.
  - Implement `restore()` to revert state back to the previous snapshot.
- [ ] Port unit tests from `packages/shared/tests/game/GameStateSnapshot.test.ts`.

## Acceptance Criteria
- [ ] Deep clone produces an independent copy with zero shared mutable references.
- [ ] Reverting restores identical board state and dice counts.
- [ ] Tests pass cleanly with `flutter test test/game/game_state_snapshot_test.dart`.
