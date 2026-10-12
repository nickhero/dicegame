# Ticket 01.7: Engine Parity & Determinism Test Suite

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `06-game-rules-and-turn-cycle.md`
- **Target Path**: `packages/client_flutter/test/game/full_engine_parity_test.dart`

## Description
Run a comprehensive determinism verification test suite comparing match traces generated in Dart against reference TypeScript match traces for identical seeds. Ensure 100% mathematical and algorithmic parity.

## Tasks
- [ ] Create `full_engine_parity_test.dart`.
- [ ] Test deterministic replay:
  - Initialize match with fixed seed `42`, 4 players, Rectangle shape, Square grid.
  - Assert that territory layout, initial ownership, starting dice, and player stats match expected reference values.
- [ ] Perform headless game simulation:
  - Simulate a complete 4-player game with deterministic random attacks until victory.
  - Verify that no NaN values, negative dice counts, or isolated territories occur.
  - Ensure match terminates with a valid winner within normal turn thresholds.

## Acceptance Criteria
- [ ] Deterministic replay produces exact match state.
- [ ] Complete engine test suite passes: `flutter test test/game/`.
