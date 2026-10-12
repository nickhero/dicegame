# Ticket 01.2: Core Domain Models & Constants

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-seeded-random-and-math.md`
- **Target Path**: `packages/client_flutter/lib/game/models/` and `packages/client_flutter/lib/game/constants.dart`

## Description
Port all fundamental domain models and game constants from `packages/shared/src/game/` to pure Dart. Ensure immutability or robust copy methods (`copyWith`) and equality operators.

## Tasks
- [ ] Port `constants.dart`:
  - Player color palette: `0x2196F3` (Blue), `0xF44336` (Red), `0x4CAF50` (Green), `0xFF9800` (Orange), `0x9C27B0` (Purple), `0x00BCD4` (Cyan).
  - Limits: `minPlayers = 2`, `maxPlayers = 6`, `maxDicePerTerritory = 8`, `minDicePerTerritory = 1`.
- [ ] Implement `Point` class (`double x, double y`) and `Cell` class (`int q, int r, double x, double y, int territoryId`).
- [ ] Implement `Player` class:
  - `id`, `name`, `color`, `isAI`, `isAlive`, `personality`, `powerUps`.
- [ ] Implement `Territory` class:
  - `id`, `ownerIndex`, `diceCount`, `cells`, `neighbors` (Set<int>), `center` (`Point`), `powerUp` (nullable).
  - Methods: `hasNeighbor(int id)`, `copyWith(...)`.
- [ ] Implement `GameState` class:
  - `territories`, `players`, `currentPlayerIndex`, `turnNumber`, `phase`, `seed`, `config`.
  - Methods: `copyWith(...)`, `activePlayer`.
- [ ] Implement `BattleResult` class:
  - `attackerTerritoryId`, `defenderTerritoryId`, `attackerRolls`, `defenderRolls`, `attackerTotal`, `defenderTotal`, `attackerWins`, `diceTransferred`.

## Acceptance Criteria
- [ ] Models compile with zero errors and no dependencies outside the Dart standard library.
- [ ] Equality checks and `copyWith` methods are unit-tested.
