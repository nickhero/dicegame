# Ticket 01.2: Core Domain Models & Constants

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `01-seeded-random-and-math.md`
- **Target Path**: `packages/client_flutter/lib/game/models/` and `packages/client_flutter/lib/game/constants.dart`

## Description
Port all fundamental domain models and game constants from `packages/shared/src/game/` to pure Dart. Ensure immutability or robust copy methods (`copyWith`) and equality operators.

## Tasks
- [x] Port `constants.dart`:
  - Player color palette: `0x2196F3` (Blue), `0xF44336` (Red), `0x4CAF50` (Green), `0xFF9800` (Orange), `0x9C27B0` (Purple), `0x00BCD4` (Cyan).
  - Limits: `minPlayers = 2`, `maxPlayers = 6`, `maxDicePerTerritory = 8`, `minDicePerTerritory = 1`.
- [x] Implement `Point` class (`double x, double y`) and `Cell` class (`int q, int r, double x, double y, int territoryId`).
- [x] Implement `Player` class:
  - `id`, `name`, `color`, `isAI`, `isAlive`, `personality`, `powerUps`.
- [x] Implement `Territory` class:
  - `id`, `ownerIndex`, `diceCount`, `cells`, `neighbors` (Set<int>), `center` (`Point`), `powerUp` (nullable).
  - Methods: `hasNeighbor(int id)`, `copyWith(...)`.
- [x] Implement `GameState` class:
  - `territories`, `players`, `currentPlayerIndex`, `turnNumber`, `phase`, `seed`, `config`.
  - Methods: `copyWith(...)`, `activePlayer`.
- [x] Implement `BattleResult` class:
  - `attackerTerritoryId`, `defenderTerritoryId`, `attackerRolls`, `defenderRolls`, `attackerTotal`, `defenderTotal`, `attackerWins`, `diceTransferred`.

## Acceptance Criteria
- [x] Models compile with zero errors and no dependencies outside the Dart standard library.
- [x] Equality checks and `copyWith` methods are unit-tested.
