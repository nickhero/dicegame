# 01 - Port Core Game Engine and Models to Dart

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `00-architecture-and-project-setup.md`
- **Target Directory**: `packages/client_flutter/lib/game/`

## Description

Port the foundational domain models, seeded random generators, map generation algorithms, battle evaluation, and turn rules from `packages/shared/src/game/` into pure Dart. The game engine must remain 100% pure Dart (no `dart:ui` or Flutter widget dependencies), fully deterministic, and achieve complete logic and mathematical parity with the TypeScript engine.

---

## Subtasks

### 01.1 Seeded Random & Math Helpers
- **Files**:
  - `packages/client_flutter/lib/game/engine/seeded_random.dart`
  - `packages/client_flutter/test/game/seeded_random_test.dart`
- [ ] Port `random.ts` PRNG (Mulberry32 or 32-bit LCG):
  - Must produce the exact same sequence of pseudo-random numbers given the same integer seed as TypeScript.
  - Implement methods: `nextFloat()`, `nextInt(min, max)`, `shuffle(list)`, `pick(list)`.
- [ ] Write parity unit tests validating identical sequence outputs against known TypeScript test seeds.

### 01.2 Core Domain Models & Constants
- **Files**:
  - `packages/client_flutter/lib/game/constants.dart`
  - `packages/client_flutter/lib/game/models/cell.dart`
  - `packages/client_flutter/lib/game/models/point.dart`
  - `packages/client_flutter/lib/game/models/player.dart`
  - `packages/client_flutter/lib/game/models/territory.dart`
  - `packages/client_flutter/lib/game/models/game_state.dart`
  - `packages/client_flutter/lib/game/models/battle_result.dart`
- [ ] Port `constants.ts`:
  - Player colors (`0x2196F3`, `0xF44336`, `0x4CAF50`, `0xFF9800`, `0x9C27B0`, `0x00BCD4`).
  - Max dice per territory (`8`), min dice (`1`).
  - Default grid dimensions and player bounds (`2..6`).
- [ ] Port `Point` (x, y) and `Cell` (q, r, x, y, territoryId).
- [ ] Port `Player`:
  - Fields: `id`, `name`, `color`, `isAI`, `isAlive`, `personality`, `powerUps`.
- [ ] Port `Territory`:
  - Fields: `id`, `ownerIndex`, `diceCount`, `cells`, `neighbors`, `center` (centroid point), `powerUp`.
  - Methods: `hasNeighbor(id)`, `copyWith()`.
- [ ] Port `GameState`:
  - Fields: `territories`, `players`, `currentPlayerIndex`, `turnNumber`, `phase`, `seed`, `gameConfig`.
- [ ] Port `BattleResult`:
  - Fields: `attackerTerritoryId`, `defenderTerritoryId`, `attackerRolls`, `defenderRolls`, `attackerTotal`, `defenderTotal`, `attackerWins`, `diceTransferred`.

### 01.3 Grids, Coordinates & Graph Utilities
- **Files**:
  - `packages/client_flutter/lib/game/engine/grid_system.dart`
  - `packages/client_flutter/lib/game/utils/graph_utils.dart`
  - `packages/client_flutter/test/game/graph_utils_test.dart`
- [ ] Implement `GridSystem`:
  - Support `SquareGrid` (4-directional / 8-directional neighbor offsets).
  - Support `HexGrid` (odd-q or axial coordinate offsets).
- [ ] Implement Graph BFS/DFS utilities:
  - Find connected components of territories owned by a player.
  - Calculate size of Largest Connected Component (LCC).
  - Check graph connectivity and find shortest paths between territories.

### 01.4 Map Generation & Map Shapes
- **Files**:
  - `packages/client_flutter/lib/game/engine/map_generator.dart`
  - `packages/client_flutter/lib/game/engine/map_shapes.dart`
  - `packages/client_flutter/test/game/map_generator_test.dart`
- [ ] Implement Shape filters in `map_shapes.dart`:
  - `rectangle`: standard bounded grid.
  - `diamond`: Manhattan distance bounding.
  - `ring`: inner and outer radius bounds.
  - `continent`: Perlin/simplex noise or cellular automata mask.
  - `islands`: BFS archipelago generator with 2–5 isolated or bridge-connected landmasses.
- [ ] Implement territory clustering & region growing:
  - Seed initial territory origins using seeded random.
  - BFS floodfill expansion assigning cells to nearest territory seed.
  - Guarantee all territories meet minimum cell threshold (no orphaned single-cell territories).
  - Build territory adjacency graph from cell borders.
  - Compute visual centroid point for each territory for dice placement.
- [ ] Initial territory and dice distribution:
  - Fair territory allocation across active players (interleaved/round-robin).
  - Fair starting dice allocation (e.g. 3x territory count distributed randomly, max 8 per territory).

### 01.5 Dice Battle Resolution
- **Files**:
  - `packages/client_flutter/lib/game/engine/dice_battle.dart`
  - `packages/client_flutter/test/game/dice_battle_test.dart`
- [ ] Implement `resolveBattle`:
  - Roll `N` dice for attacker (1..N d6) and `M` dice for defender (1..M d6).
  - Factor in power-ups:
    - Attacker `Charge`: +2 extra dice rolled.
    - Defender `Shield`: +3 flat defense bonus added to defender total.
  - Tie-breaker: Defender wins ties (`attackerTotal > defenderTotal` is strictly required for victory).
  - State mutation on victory: Attacker leaves 1 die on source territory, moves `(attackerDice - 1)` dice to conquered territory. Defender is eliminated from that territory.
  - State mutation on defeat: Attacker territory drops to 1 die. Defender retains remaining dice.
- [ ] Implement `estimateWinProbability(atkDice, defDice, atkPowerUp, defPowerUp)`:
  - Sigmoid-based probability estimator matching TypeScript formula for hover tooltips.

### 01.6 Game Rules & Turn Cycle
- **Files**:
  - `packages/client_flutter/lib/game/engine/game_rules.dart`
  - `packages/client_flutter/test/game/game_rules_test.dart`
- [ ] Implement validation rules:
  - `canAttack(state, fromId, toId)`: check ownership, adjacency, dice > 1, active player turn, non-allied target.
- [ ] Implement `executeAttack(state, fromId, toId, battleResult)`:
  - Applies battle outcome to game state and checks for player elimination.
- [ ] Implement `endTurn(state)`:
  - Calculate reinforcement dice earned based on player's Largest Connected Component (LCC).
  - Distribute reinforcement dice across player's territories (respecting max 8 dice limit, storing surplus in reserve if configured).
  - Advance `currentPlayerIndex` to next active player (skipping eliminated players).
  - Increment `turnNumber` on completing round.
- [ ] Implement `checkGameEnd(state)`:
  - Returns winning player when only one player remains with owned territories.

### 01.7 Unit & Parity Test Suite
- **Files**:
  - `packages/client_flutter/test/game/full_engine_parity_test.dart`
- [ ] Port Vitest test suites from `packages/shared/tests/game/`:
  - `DiceBattle.test.ts` -> `dice_battle_test.dart`
  - `GameRules.test.ts` -> `game_rules_test.dart`
  - `MapGenerator.test.ts` -> `map_generator_test.dart`
  - `MapShapes.test.ts` -> `map_shapes_test.dart`
- [ ] Add full simulation match fuzz test: run 50 headless automated matches to completion to verify no deadlocks or crashes.

---

## Acceptance Criteria
- [ ] All engine classes compile in pure Dart with zero Flutter framework dependencies.
- [ ] Map generator generates playable, connected maps for all 5 shapes across Square and Hex grids.
- [ ] Battle resolution matches the TypeScript rules (including defender tie advantage and shield/charge power-up bonuses).
- [ ] All unit tests pass with `flutter test test/game/`.
