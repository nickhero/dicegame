import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('rollDice', () {
    test('returns correct number of dice', () {
      final SeededRandom rng = SeededRandom(42);
      expect(rollDice(5, rng).length, equals(5));
      expect(rollDice(1, rng).length, equals(1));
      expect(rollDice(8, rng).length, equals(8));
    });

    test('all values are between 1 and 6', () {
      final SeededRandom rng = SeededRandom(42);
      for (int n = 1; n <= 8; n++) {
        final List<int> rolls = rollDice(n, rng);
        for (final int r in rolls) {
          expect(r, inInclusiveRange(1, 6));
        }
      }
    });

    test('is deterministic with same seed', () {
      final SeededRandom rng1 = SeededRandom(42);
      final SeededRandom rng2 = SeededRandom(42);
      expect(rollDice(8, rng1), equals(rollDice(8, rng2)));
    });
  });

  group('sumRolls', () {
    test('sums correctly and returns 0 for empty list', () {
      expect(sumRolls(<int>[1, 2, 3]), equals(6));
      expect(sumRolls(<int>[6, 6, 6, 6]), equals(24));
      expect(sumRolls(<int>[1]), equals(1));
      expect(sumRolls(<int>[]), equals(0));
    });
  });

  group('resolveBattle', () {
    test('returns correct structure and diceTransferred', () {
      final SeededRandom rng = SeededRandom(42);
      final BattleResult result = resolveBattle(3, 2, rng);
      expect(result.attackerRolls.length, equals(3));
      expect(result.defenderRolls.length, equals(2));
      expect(result.attackerTotal, equals(sumRolls(result.attackerRolls)));
      expect(result.defenderTotal, equals(sumRolls(result.defenderRolls)));
      expect(
        result.diceTransferred,
        equals(result.attackerWins ? 2 : 0),
      );
    });

    test('attacker wins only when strictly greater (defender wins ties)', () {
      final SeededRandom rng = SeededRandom(123);
      for (int i = 0; i < 200; i++) {
        final BattleResult result = resolveBattle(4, 4, rng);
        if (result.attackerTotal > result.defenderTotal) {
          expect(result.attackerWins, isTrue);
          expect(result.diceTransferred, equals(3));
        } else {
          expect(result.attackerWins, isFalse);
          expect(result.diceTransferred, equals(0));
        }
      }
    });

    test('more dice generally wins more often', () {
      int wins8v2 = 0;
      int wins2v8 = 0;
      const int trials = 1000;

      for (int i = 0; i < trials; i++) {
        if (resolveBattle(8, 2, SeededRandom(i)).attackerWins) wins8v2++;
        if (resolveBattle(2, 8, SeededRandom(i)).attackerWins) wins2v8++;
      }

      expect(wins8v2, greaterThan(trials * 0.9));
      expect(wins2v8, lessThan(trials * 0.05));
    });
  });

  group('estimateWinProbability', () {
    test('returns a value between 0 and 1', () {
      for (int a = 1; a <= 8; a++) {
        for (int d = 1; d <= 8; d++) {
          final double p = estimateWinProbability(a, d);
          expect(p, greaterThan(0.0));
          expect(p, lessThan(1.0));
        }
      }
    });

    test('higher attacker dice gives higher probability', () {
      final double p3v3 = estimateWinProbability(3, 3);
      final double p4v3 = estimateWinProbability(4, 3);
      final double p5v3 = estimateWinProbability(5, 3);
      expect(p4v3, greaterThan(p3v3));
      expect(p5v3, greaterThan(p4v3));
    });

    test('equal dice gives approximately 40% for attacker', () {
      final double p = estimateWinProbability(4, 4);
      expect(p, greaterThan(0.3));
      expect(p, lessThan(0.5));
      expect(p, closeTo(0.401312339887548, 1e-12));
    });

    test('charge increases win probability and shield decreases it', () {
      final double baseOdds = estimateWinProbability(3, 3);
      final double chargeOdds = estimateWinProbability(
        3,
        3,
        attackerPowerUp: 'charge',
      );
      final double shieldOdds = estimateWinProbability(
        3,
        3,
        defenderPowerUp: 'shield',
      );
      expect(chargeOdds, greaterThan(baseOdds));
      expect(shieldOdds, lessThan(baseOdds));
    });
  });

  group('resolveBattle power-ups', () {
    test('charge adds extra dice to attacker roll and is consumed', () {
      final SeededRandom rng = SeededRandom(42);
      final Territory attacker = Territory(
        id: 0,
        diceCount: 8,
        powerUp: PowerUpType.charge,
      );
      final BattleResult result = resolveBattle(
        8,
        4,
        rng,
        attackerTerritory: attacker,
      );
      expect(result.attackerRolls.length, equals(8 + chargeExtraDice));
      expect(result.attackerTotal, equals(sumRolls(result.attackerRolls)));
      expect(attacker.powerUp, isNull);
    });

    test('shield adds flat +3 bonus to defender total and is consumed', () {
      final SeededRandom rng = SeededRandom(99);
      final Territory defender = Territory(
        id: 1,
        diceCount: 3,
        powerUp: PowerUpType.shield,
      );
      final BattleResult result = resolveBattle(
        4,
        3,
        rng,
        defenderTerritory: defender,
      );
      expect(result.defenderRolls.length, equals(3));
      expect(
        result.defenderTotal,
        equals(sumRolls(result.defenderRolls) + shieldDefenseBonus),
      );
      expect(defender.powerUp, isNull);
    });

    test('supports string powerUp parameters directly', () {
      final BattleResult rCharge = resolveBattle(
        4,
        3,
        SeededRandom(42),
        attackerPowerUp: 'charge',
      );
      expect(rCharge.attackerRolls.length, equals(6));

      final BattleResult rShield = resolveBattle(
        4,
        3,
        SeededRandom(42),
        defenderPowerUp: 'shield',
      );
      expect(
        rShield.defenderTotal,
        equals(sumRolls(rShield.defenderRolls) + 3),
      );
    });
  });
}
