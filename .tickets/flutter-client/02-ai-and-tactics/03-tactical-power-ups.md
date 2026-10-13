# Ticket 02.3: Tactical Power-Ups Lifecycle

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `01-ai-personalities-and-weights.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/power_ups.dart`
- **Test Path**: `packages/client_flutter/test/game/power_ups_test.dart`

## Description
Port the tactical power-ups system: spawning, capture, activation, and combat modification for Shield, Charge, Fortify, and Reinforce.

## Tasks
- [x] Define `PowerUpType` enum:
  - `shield`: Adds +3 defense to territory total when attacked.
  - `charge`: Adds +2 extra dice to territory roll when attacking.
  - `fortify`: Prevents losing more than 50% dice on failed defense.
  - `reinforce`: Instantly adds +3 bonus dice to territory upon conquest.
- [x] Implement `spawnPowerUps(GameState state, SeededRandom random)`:
  - Periodic spawning on neutral/unoccupied territories or upon game initialization when enabled.
- [x] Implement power-up capture on conquest:
  - When an enemy territory holding a power-up is captured, transferring dice claim the effect.
- [x] Port unit tests from `packages/shared/tests/game/PowerUps.test.ts`.

## Acceptance Criteria
- [x] Power-ups spawn deterministically on valid territories.
- [x] Power-up modifiers apply correctly in battle calculations.
- [x] Tests pass cleanly with `flutter test test/game/power_ups_test.dart`.
