/// Deterministic Park-Miller LCG pseudo-random number generator.
///
/// Produces bit-for-bit identical sequences to `SeededRandom` in
/// `packages/shared/src/utils/random.ts`.
class SeededRandom {
  SeededRandom([num? seed])
      : _seed = (seed != null && seed.isFinite && seed > 0)
            ? seed.floor()
            : 1;

  int _seed;

  /// Current internal seed state (exposed for snapshot/debugging).
  int get state => _seed;
  set state(int value) => _seed = value > 0 ? value : 1;

  /// Creates an independent clone with the same internal LCG state.
  SeededRandom clone() => SeededRandom(_seed);

  /// Returns a pseudo-random double in the range `[0, 1)`.
  double nextFloat() {
    _seed = (_seed * 16807) % 2147483647;
    return (_seed - 1) / 2147483646;
  }

  /// Alias for [nextFloat] matching TypeScript `SeededRandom.next()`.
  double next() => nextFloat();

  /// Returns a pseudo-random integer in the inclusive range `[min, max]`.
  int nextInt(int min, int max) {
    return (nextFloat() * (max - min + 1)).floor() + min;
  }

  /// Shuffles [items] in place using Fisher-Yates and returns the same list.
  List<T> shuffle<T>(List<T> items) {
    for (int i = items.length - 1; i > 0; i--) {
      final int j = nextInt(0, i);
      final T tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  /// Picks a random element from [items].
  T pick<T>(List<T> items) {
    if (items.isEmpty) {
      throw ArgumentError.value(items, 'items', 'Cannot pick from empty list');
    }
    return items[nextInt(0, items.length - 1)];
  }
}

/// Hashes a string seed into a positive 32-bit integer matching JS `hashSeedString`.
int hashSeedString(String input) {
  int hash = 0;
  for (int i = 0; i < input.length; i++) {
    final int shifted = ((hash & 0xFFFFFFFF) << 5).toSigned(32);
    hash = (shifted - hash + input.codeUnitAt(i)).toSigned(32);
  }
  final int absHash = hash.abs();
  return absHash == 0 ? 1 : absHash;
}
