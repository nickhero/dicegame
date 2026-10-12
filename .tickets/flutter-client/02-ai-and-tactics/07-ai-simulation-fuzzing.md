# Ticket 02.7: Headless AI Simulation & Fuzzing Test Suite

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `02-ai-decision-engine.md`, `03-tactical-power-ups.md`, `05-diplomatic-alliances.md`
- **Target Path**: `packages/client_flutter/test/game/ai_simulation_test.dart`

## Description
Run high-volume headless simulation and fuzzing tests pitting AI players against each other across varied configurations (2–6 players, square and hex grids, all 5 map shapes, with and without power-ups/alliances) to ensure 100% stability, no deadlocks, and clean game termination.

## Tasks
- [ ] Create `ai_simulation_test.dart`.
- [ ] Execute 100 automated headless matches to completion:
  - Randomize player count (2 to 6).
  - Assign random AI personalities to each slot.
  - Test all 5 map shapes (Rectangle, Diamond, Ring, Continent, Islands).
  - Test both Square and Hexagonal grids.
  - Verify every match terminates with exactly one winner in `< 250` turns.
  - Assert that no exceptions, infinite loops, or illegal states occur.

## Acceptance Criteria
- [ ] 100 automated matches complete successfully.
- [ ] Zero deadlocks, unhandled exceptions, or out-of-bounds errors.
- [ ] `flutter test test/game/ai_simulation_test.dart` passes.
