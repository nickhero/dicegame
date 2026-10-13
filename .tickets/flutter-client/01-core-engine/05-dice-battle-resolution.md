# Ticket 01.5: Dice Battle Resolution & Probabilities

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `02-core-domain-models-and-constants.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/dice_battle.dart`
- **Test Path**: `packages/client_flutter/test/game/dice_battle_test.dart`

## Description
Port the dice battle resolution system and mathematical win probability estimator. Ensure defender tie-advantage parity and proper modifier handling for Shield (+3 defense) and Charge (+2 attack dice) power-ups.

## Tasks
- [x] Implement `resolveBattle`:
  - Input: `int attackerDice, int defenderDice, SeededRandom random, {String? attackerPowerUp, String? defenderPowerUp}`.
  - Determine roll counts:
    - Base attacker rolls = `attackerDice`. If attacker has `Charge`, add +2 dice.
    - Base defender rolls = `defenderDice`.
  - Roll `1..6` for each die and calculate sums:
    - `attackerTotal = sum(attackerRolls)`.
    - `defenderTotal = sum(defenderRolls)`. If defender has `Shield`, add +3 to `defenderTotal`.
  - Evaluate outcome:
    - `attackerWins = attackerTotal > defenderTotal` (Defender strictly wins ties).
  - Compute dice transfer:
    - On win: Attacker leaves 1 die on source, moves `attackerDice - 1` dice to conquered territory.
    - On loss: Attacker territory reduced to 1 die. Defender maintains current dice.
  - Return comprehensive `BattleResult`.
- [x] Implement `estimateWinProbability(int attackerDice, int defenderDice, {String? attackerPowerUp, String? defenderPowerUp})`:
  - Calculate effective dice difference incorporating power-up modifiers.
  - Apply sigmoid approximation: `1 / (1 + exp(-0.8 * diff + 0.4))`.
- [x] Port unit tests from `packages/shared/tests/game/DiceBattle.test.ts`.

## Acceptance Criteria
- [x] Defender wins on tied totals.
- [x] Shield adds +3 to defender total; Charge adds +2 dice to attacker roll.
- [x] Win probability estimates match TypeScript reference values.
- [x] Tests pass cleanly with `flutter test test/game/dice_battle_test.dart`.
