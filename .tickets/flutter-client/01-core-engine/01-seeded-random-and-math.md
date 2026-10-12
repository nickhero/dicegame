# Ticket 01.1: Seeded Random & Math Helpers

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `../00-setup/05-headless-smoke-test.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/seeded_random.dart`
- **Test Path**: `packages/client_flutter/test/game/seeded_random_test.dart`

## Description
Port the seeded pseudo-random number generator (`Mulberry32` or 32-bit LCG from `packages/shared/src/utils/random.ts`) to pure Dart. The PRNG must produce bit-for-bit identical sequences of pseudo-random numbers given the same seed as the TypeScript implementation to ensure deterministic map generation, battle replay, and AI simulations.

## Tasks
- [ ] Implement `SeededRandom` class in `seeded_random.dart`:
  - `SeededRandom([int? seed])` constructor.
  - `double nextFloat()`: Returns double in range `[0, 1)`.
  - `int nextInt(int min, int max)`: Inclusive integer range `[min, max]`.
  - `List<T> shuffle<T>(List<T> items)`: Fisher-Yates shuffle using seeded random.
  - `T pick<T>(List<T> items)`: Pick a random element from list.
- [ ] Implement bitwise 32-bit integer operations in Dart (`& 0xFFFFFFFF`) to match JavaScript 32-bit integer arithmetic.
- [ ] Port test vectors from `packages/shared/tests/utils/random.test.ts`.
- [ ] Verify that seed 12345 produces the identical sequence in Dart and TypeScript.

## Acceptance Criteria
- [ ] `SeededRandom` generates identical random sequences to `packages/shared/src/utils/random.ts`.
- [ ] Unit tests pass with `flutter test test/game/seeded_random_test.dart`.
