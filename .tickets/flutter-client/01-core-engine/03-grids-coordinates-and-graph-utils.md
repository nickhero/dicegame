# Ticket 01.3: Grids, Coordinates & Graph Utilities

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `02-core-domain-models-and-constants.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/grid_system.dart` and `packages/client_flutter/lib/game/utils/graph_utils.dart`
- **Test Path**: `packages/client_flutter/test/game/graph_utils_test.dart`

## Description
Implement the mathematical grid coordinate systems (Square and Hexagonal odd-q) and graph algorithms required for territory connectivity, neighbor detection, and Largest Connected Component (LCC) calculation.

## Tasks
- [ ] Implement `GridSystem`:
  - `SquareGrid`: Coordinate conversions, 4-neighbor and 8-neighbor offsets.
  - `HexGrid`: Odd-q column-offset coordinates, 6-neighbor offsets, axial and cube conversions.
- [ ] Implement `GraphUtils`:
  - `findConnectedComponents(List<Territory> territories, int playerIndex)`: Computes all disjoint connected clusters of territories owned by the specified player using BFS/DFS.
  - `findLargestConnectedComponent(List<Territory> territories, int playerIndex)`: Returns the maximum size of a connected territory component for the player (used for reinforcement dice calculation).
  - `isGraphConnected(List<Territory> territories)`: Validates that the entire game board is a single connected graph with no unreachable islands.
- [ ] Port unit tests from `packages/shared/tests/utils/graph.test.ts`.

## Acceptance Criteria
- [ ] Neighbor calculations match square and hexagonal layout specifications.
- [ ] LCC calculation accurately identifies the player's largest cluster across various test configurations.
- [ ] `flutter test test/game/graph_utils_test.dart` passes.
