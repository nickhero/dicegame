import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Rolls [n] 6-sided dice (`1..6`) using [rng].
List<int> rollDice(int n, SeededRandom rng) {
  final List<int> results = <int>[];
  for (int i = 0; i < n; i++) {
    results.add(rng.nextInt(1, 6));
  }
  return results;
}

/// Sums an array of dice [rolls].
int sumRolls(List<int> rolls) {
  int sum = 0;
  for (final int r in rolls) {
    sum += r;
  }
  return sum;
}

bool _isPowerUp(Object? powerUp, PowerUpType target) {
  if (powerUp == null) return false;
  if (powerUp is PowerUpType) return powerUp == target;
  if (powerUp is String) return powerUp.toLowerCase() == target.name;
  return false;
}

/// Resolves a dice battle between an attacker and defender.
///
/// Mirrors `resolveBattle` in `packages/shared/src/game/DiceBattle.ts`.
/// Defender wins on ties (`attackerWins = attackerTotal > defenderTotal`).
BattleResult resolveBattle(
  int attackerDice,
  int defenderDice,
  SeededRandom random, {
  Territory? attackerTerritory,
  Territory? defenderTerritory,
  Object? attackerPowerUp,
  Object? defenderPowerUp,
  int? attackerTerritoryId,
  int? defenderTerritoryId,
}) {
  int effectiveAttackDice = attackerDice;
  final Object? atkPower = attackerPowerUp ?? attackerTerritory?.powerUp;
  if (_isPowerUp(atkPower, PowerUpType.charge)) {
    effectiveAttackDice += chargeExtraDice;
    if (attackerTerritory?.powerUp == PowerUpType.charge) {
      attackerTerritory!.powerUp = null;
    }
  }

  final List<int> attackerRolls = rollDice(effectiveAttackDice, random);
  final List<int> defenderRolls = rollDice(defenderDice, random);
  final int attackerTotal = sumRolls(attackerRolls);
  int defenderTotal = sumRolls(defenderRolls);

  final Object? defPower = defenderPowerUp ?? defenderTerritory?.powerUp;
  if (_isPowerUp(defPower, PowerUpType.shield)) {
    defenderTotal += shieldDefenseBonus;
    if (defenderTerritory?.powerUp == PowerUpType.shield) {
      defenderTerritory!.powerUp = null;
    }
  }

  final bool attackerWins = attackerTotal > defenderTotal;
  final int diceTransferred =
      attackerWins ? math.max(0, attackerDice - 1) : 0;

  return BattleResult(
    attackerTerritoryId: attackerTerritoryId ?? attackerTerritory?.id ?? -1,
    defenderTerritoryId: defenderTerritoryId ?? defenderTerritory?.id ?? -1,
    attackerRolls: attackerRolls,
    defenderRolls: defenderRolls,
    attackerTotal: attackerTotal,
    defenderTotal: defenderTotal,
    attackerWins: attackerWins,
    diceTransferred: diceTransferred,
  );
}

/// Estimates the attacker's win probability using a logistic sigmoid approximation.
///
/// Mirrors `estimateWinProbability` in `packages/shared/src/game/DiceBattle.ts`.
double estimateWinProbability(
  int attackerDice,
  int defenderDice, {
  Object? attackerPowerUp,
  Object? defenderPowerUp,
}) {
  int effectiveAtk = attackerDice;
  int effectiveDef = defenderDice;

  if (_isPowerUp(attackerPowerUp, PowerUpType.charge)) {
    effectiveAtk += chargeExtraDice;
  }
  if (_isPowerUp(defenderPowerUp, PowerUpType.shield)) {
    effectiveDef += 1;
  }

  final int diff = effectiveAtk - effectiveDef;
  return 1.0 / (1.0 + math.exp(-0.8 * diff + 0.4));
}
