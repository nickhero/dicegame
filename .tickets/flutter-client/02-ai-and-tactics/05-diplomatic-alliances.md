# Ticket 02.5: Diplomatic Alliances & Negotiation

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `01-ai-personalities-and-weights.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/alliance.dart`
- **Test Path**: `packages/client_flutter/test/game/alliance_test.dart`

## Description
Port the diplomacy and non-aggression alliance system. Support alliance proposals, AI acceptance evaluations based on personality, non-aggression enforcement, duration countdowns, and betrayal penalties.

## Tasks
- [x] Model `AlliancePact`:
  - `playerA`, `playerB`, `turnsRemaining`, `isActive`.
- [x] Implement AI proposal response logic:
  - Evaluation based on personality (Turtle/Cautious receptive to pacts; Aggressive/Reckless likely to reject).
  - Common enemy evaluation: players sharing borders with the dominant match leader are more likely to ally.
- [x] Implement alliance lifecycle:
  - Turn transition decrements `turnsRemaining`.
  - Non-aggression enforcement (`canAttack` returns false for allied targets).
  - Betrayal handling: breaking an alliance applies severe reputation penalty.
- [x] Port unit tests from `packages/shared/tests/game/Alliance.test.ts`.

## Acceptance Criteria
- [x] Active alliances prevent mutual attacks.
- [x] AI accepts or rejects proposals logically based on personalities and board state.
- [x] Tests pass cleanly with `flutter test test/game/alliance_test.dart`.
