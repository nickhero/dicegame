import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SeededRandom', () {
    test('produces deterministic results with same seed', () {
      final SeededRandom rng1 = SeededRandom(42);
      final SeededRandom rng2 = SeededRandom(42);
      for (int i = 0; i < 100; i++) {
        expect(rng1.nextFloat(), equals(rng2.nextFloat()));
      }
    });

    test('produces bit-for-bit identical sequence to TypeScript for seed 12345', () {
      final SeededRandom rng = SeededRandom(12345);
      const List<double> expectedFloats = <double>[
        0.09661652808693845,
        0.8339946273099581,
        0.9477024976608367,
        0.035878594532495915,
        0.011545852768743274,
        0.05115521983351113,
        0.765787167722161,
        0.5849297392041699,
        0.9141300529373159,
        0.7838003894163299,
      ];
      for (final double expected in expectedFloats) {
        expect(rng.nextFloat(), equals(expected));
      }

      final SeededRandom rngInts = SeededRandom(12345);
      final List<int> actualInts = List<int>.generate(
        10,
        (_) => rngInts.nextInt(1, 6),
      );
      expect(actualInts, equals(<int>[1, 6, 6, 1, 1, 1, 5, 4, 6, 5]));

      final SeededRandom rngShuffle = SeededRandom(12345);
      expect(
        rngShuffle.shuffle(<int>[1, 2, 3, 4, 5, 6, 7, 8]),
        equals(<int>[3, 2, 4, 5, 8, 7, 6, 1]),
      );
    });

    test('produces different results with different seeds', () {
      final SeededRandom rng1 = SeededRandom(42);
      final SeededRandom rng2 = SeededRandom(99);
      final List<double> results1 = List<double>.generate(
        10,
        (_) => rng1.next(),
      );
      final List<double> results2 = List<double>.generate(
        10,
        (_) => rng2.next(),
      );
      expect(results1, isNot(equals(results2)));
    });

    test('nextFloat() returns values in [0, 1)', () {
      final SeededRandom rng = SeededRandom(123);
      for (int i = 0; i < 1000; i++) {
        final double val = rng.nextFloat();
        expect(val, greaterThanOrEqualTo(0.0));
        expect(val, lessThan(1.0));
      }
    });

    test('nextInt() returns values in [min, max]', () {
      final SeededRandom rng = SeededRandom(456);
      for (int i = 0; i < 1000; i++) {
        final int val = rng.nextInt(3, 7);
        expect(val, greaterThanOrEqualTo(3));
        expect(val, lessThanOrEqualTo(7));
      }
    });

    test('nextInt() covers the full range', () {
      final SeededRandom rng = SeededRandom(789);
      final Set<int> seen = <int>{};
      for (int i = 0; i < 1000; i++) {
        seen.add(rng.nextInt(1, 6));
      }
      expect(seen.length, equals(6));
    });

    test('shuffle() produces a permutation and is deterministic', () {
      final List<int> arr = <int>[1, 2, 3, 4, 5, 6, 7, 8];
      final SeededRandom rng1 = SeededRandom(42);
      final SeededRandom rng2 = SeededRandom(42);
      final List<int> shuffled1 = rng1.shuffle(<int>[...arr]);
      final List<int> shuffled2 = rng2.shuffle(<int>[...arr]);
      expect(shuffled1, equals(shuffled2));
      expect(<int>[...shuffled1]..sort(), equals(arr));
    });

    test('handles degenerate seeds (null, zero, negative, NaN, Infinity)', () {
      final List<num?> seeds = <num?>[
        null,
        0,
        -5,
        double.nan,
        double.infinity,
        double.negativeInfinity,
      ];
      for (final num? seed in seeds) {
        final SeededRandom rng = SeededRandom(seed);
        for (int i = 0; i < 100; i++) {
          final double val = rng.nextFloat();
          expect(val, greaterThanOrEqualTo(0.0));
          expect(val, lessThan(1.0));
        }
      }
    });

    test('pick() returns an element from the list', () {
      final SeededRandom rng = SeededRandom(42);
      const List<String> arr = <String>['a', 'b', 'c'];
      for (int i = 0; i < 50; i++) {
        expect(arr, contains(rng.pick(arr)));
      }
    });

    test('hashSeedString produces deterministic 32-bit positive integer', () {
      expect(hashSeedString('dicewars'), greaterThan(0));
      expect(hashSeedString('dicewars'), equals(hashSeedString('dicewars')));
      expect(hashSeedString(''), equals(1));
    });
  });
}
