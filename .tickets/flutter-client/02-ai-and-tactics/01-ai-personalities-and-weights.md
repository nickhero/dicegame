# Ticket 02.1: 6 AI Personalities & Tuning Weights

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/07-engine-parity-test-suite.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/ai_personality.dart`
- **Test Path**: `packages/client_flutter/test/game/ai_personality_test.dart`

## Description
Port the 6 AI personality profiles and their heuristic scoring weight matrices from `packages/shared/src/game/AIPersonality.ts` into pure Dart.

## Tasks
- [ ] Define `AIPersonalityType` enum:
  - `cautious`: Requires high win probability (~75%+), avoids exposed frontiers.
  - `balanced`: Requires moderate probability (~60%), balances expansion and consolidation.
  - `aggressive`: Attacks on low thresholds (~45%), targets largest threats.
  - `reckless`: Attacks on even or negative odds (~35%+), prioritizes high-dice battles.
  - `expansionist`: Focuses on growing Largest Connected Component (LCC).
  - `turtle`: Hoards dice on a compact core, rarely initiates attacks unless holding 8-to-1 advantage.
- [ ] Define `AIPersonality` configuration model:
  - `minWinProbability`: Threshold below which attacks are rejected.
  - `expansionWeight`: Value multiplier for increasing connected territory count.
  - `threatWeight`: Multiplier for eliminating strong opponent borders.
  - `borderConsolidationWeight`: Bonus for reducing exposed border count.
  - `powerUpPriority`: Priority weight for capturing territories holding power-ups.
- [ ] Port unit tests from `packages/shared/tests/game/AIPersonality.test.ts`.

## Acceptance Criteria
- [ ] All 6 personalities are defined with distinct heuristic weights matching TypeScript values.
- [ ] Tests pass cleanly with `flutter test test/game/ai_personality_test.dart`.
