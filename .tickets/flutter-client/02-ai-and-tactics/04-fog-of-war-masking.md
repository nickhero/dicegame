# Ticket 02.4: Fog of War Masking & Visibility

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/02-core-domain-models-and-constants.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/fog_of_war.dart`
- **Test Path**: `packages/client_flutter/test/game/fog_of_war_test.dart`

## Description
Port the fog of war vision system. Calculate player visibility sets and provide state filtering to obscure hidden enemy dice counts and territory details when fog of war is enabled.

## Tasks
- [x] Implement `FogOfWar`:
  - `computeVisibleTerritoryIds(GameState state, int playerIndex)`:
    - Visible set = all territories owned by `playerIndex` + all direct adjacent neighbors.
  - `filterStateForPlayer(GameState state, int playerIndex)`:
    - Returns a masked copy of `GameState` where territories outside the visibility set have hidden dice counts (e.g. `diceCount = 0` or flagged obscured) and hidden owner identities.
- [x] Port unit tests from `packages/shared/tests/game/FogOfWar.test.ts`.

## Acceptance Criteria
- [x] Owned territories and adjacent neighbors are always visible.
- [x] Distant enemy territories are completely obscured.
- [x] Tests pass cleanly with `flutter test test/game/fog_of_war_test.dart`.
