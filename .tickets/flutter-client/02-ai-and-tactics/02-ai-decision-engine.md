# Ticket 02.2: AI Decision Engine & Move Planner

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-ai-personalities-and-weights.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/ai_player.dart`
- **Test Path**: `packages/client_flutter/test/game/ai_player_test.dart`

## Description
Port the AI move selection algorithm (`AIPlayer`). Implement candidate move generation, heuristic scoring according to personality weights, target sorting, and turn plan creation.

## Tasks
- [ ] Implement `AIPlayer.chooseMoves(GameState state, int playerIndex)`:
  - Find all candidate attack pairs `(fromId, toId)`:
    - `fromId` owned by `playerIndex`, `diceCount > 1`.
    - `toId` owned by enemy or neutral player, adjacent to `fromId`.
    - Exclude allied players.
  - Calculate win probability for each candidate using `estimateWinProbability`.
  - Filter candidates based on `personality.minWinProbability`.
  - Compute utility score for each attack:
    - Expected territory value + LCC delta + power-up bonus - defensive vulnerability penalty.
  - Sort candidate attacks by descending score.
  - Apply personality attack volume caps (e.g. Turtle stops early; Aggressive continues while viable).
  - Return ordered list of moves to execute.
- [ ] Port unit tests from `packages/shared/tests/game/AIPlayer.test.ts`.

## Acceptance Criteria
- [ ] AI generates valid, rule-compliant attack plans.
- [ ] AI behavior noticeably reflects personality profiles (Turtle attacks infrequently; Aggressive attacks frequently).
- [ ] Tests pass cleanly with `flutter test test/game/ai_player_test.dart`.
