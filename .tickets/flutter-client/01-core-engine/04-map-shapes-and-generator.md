# Ticket 01.4: Map Generation & Map Shapes

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `03-grids-coordinates-and-graph-utils.md`
- **Target Path**: `packages/client_flutter/lib/game/engine/map_generator.dart` and `map_shapes.dart`
- **Test Path**: `packages/client_flutter/test/game/map_generator_test.dart` and `map_shapes_test.dart`

## Description
Port the procedural map generator and shape filtering algorithms. Support all 5 map shapes (Rectangle, Diamond, Ring, Continent, Islands) across both Square and Hexagonal grids, ensuring clean territory clustering, connectivity, and fair starting player distribution.

## Tasks
- [ ] Implement `MapShape` enum and mask generators in `map_shapes.dart`:
  - `rectangle`: Standard rectangular grid.
  - `diamond`: Center-anchored diamond mask based on Manhattan distance.
  - `ring`: Concentric donut mask with inner hollow radius.
  - `continent`: Organic coastline cellular automata / noise mask.
  - `islands`: BFS archipelago generator creating 2–5 distinct landmasses with narrow shallow bridges or straits.
- [ ] Implement territory clustering & expansion in `MapGenerator`:
  - Seed `N` territory origins randomly using `SeededRandom`.
  - Perform multi-source BFS floodfill to grow territories cell-by-cell.
  - Eliminate or merge undersized orphan territories.
  - Compute territory adjacency graph from touching cell boundaries.
  - Compute centroid (`Point center`) for each territory for dice placement.
- [ ] Implement initial territory & dice distribution:
  - Distribute territories evenly across active players (round-robin).
  - Allocate initial dice: total dice = `3 * territoryCount` distributed randomly across owned territories (clamped between 1 and 8).
- [ ] Port test suites from `packages/shared/tests/game/MapGenerator.test.ts` and `MapShapes.test.ts`.

## Acceptance Criteria
- [ ] All 5 shapes generate valid, connected maps with proper territory adjacency.
- [ ] Initial territory and dice allocations are strictly balanced across players.
- [ ] Tests pass cleanly with `flutter test test/game/map_generator_test.dart`.
