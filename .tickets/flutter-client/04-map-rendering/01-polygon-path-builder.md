# Ticket 04.1: Polygon Geometry & Path Builder

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/04-map-shapes-and-generator.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/territory_path_builder.dart`
- **Test Path**: `packages/client_flutter/test/ui/territory_path_builder_test.dart`

## Description
Build the `TerritoryPathBuilder` to calculate vector `Path` objects for square and hexagonal territory cells. Assemble unified territory outline paths and cache path geometries for fast repainting.

## Tasks
- [ ] Calculate individual cell paths:
  - Square cells: 4-point closed polygon.
  - Hexagonal cells: 6-point regular hexagon (pointy-topped or flat-topped) with configurable radius $R$.
- [ ] Combine cell paths per territory:
  - Combine cell paths into a unified territory `Path`.
  - Cache constructed `Path` per territory ID so paths are not recomputed on every paint tick.
- [ ] Calculate territory perimeter stroke path (external border edges between neighboring territories).
- [ ] Write unit tests for path bounding box and containment.

## Acceptance Criteria
- [ ] Clean vector paths for both Square and Hexagon grids with no gaps.
- [ ] Paths are cached efficiently.
- [ ] Tests pass cleanly with `flutter test test/ui/territory_path_builder_test.dart`.
