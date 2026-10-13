# Ticket 04.1: Polygon Geometry & Path Builder

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `../01-core-engine/04-map-shapes-and-generator.md`
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/territory_path_builder.dart`
- **Test Path**: `packages/client_flutter/test/ui/territory_path_builder_test.dart`

## Description
Build the `TerritoryPathBuilder` to calculate vector `Path` objects for square and hexagonal territory cells. Assemble unified territory outline paths and cache path geometries for fast repainting.

## Tasks
- [x] Calculate individual cell paths:
  - Square cells: 4-point closed polygon.
  - Hexagonal cells: 6-point regular hexagon (pointy-topped or flat-topped) with configurable radius $R$.
- [x] Combine cell paths per territory:
  - Combine cell paths into a unified territory `Path`.
  - Cache constructed `Path` per territory ID so paths are not recomputed on every paint tick.
- [x] Calculate territory perimeter stroke path (external border edges between neighboring territories).
- [x] Write unit tests for path bounding box and containment.

## Acceptance Criteria
- [x] Clean vector paths for both Square and Hexagon grids with no gaps.
- [x] Paths are cached efficiently.
- [x] Tests pass cleanly with `flutter test test/ui/territory_path_builder_test.dart`.

## 🎨 Premium Add-On (required by 04.3 / 04.5 / 06.3)
- [x] `sharedBorder(int a, int b) → Path`: open polyline of all cell edges shared between two territories (cached per pair). Used for win-odds projection, alliance seams and the conquest wipe origin.
- [x] `centroidOf(id)`: visual center = pole of inaccessibility (largest inscribed circle; approximate with the cell farthest from the perimeter), **not** the arithmetic mean — keeps dice stacks inside concave / C-shaped territories.
- [x] `perimeterOf(id) → Path` as a separate stroke-only path (used by hover glow and gutter stroke).
- [x] Tests: `sharedBorder` is empty for non-adjacent pairs; centroid lies inside the territory for 100 generated maps.
