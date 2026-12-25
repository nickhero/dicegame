import 'dart:collection';
import 'dart:math' as math;
import 'dart:ui';

import 'package:client_flutter/game/engine/grid_system.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Pre-computes, optimizes, and caches vector [Path] geometries, perimeters,
/// shared borders, and visual centroids for game board rendering (Ticket 04.1).
class TerritoryPathBuilder {
  TerritoryPathBuilder({
    required this.territories,
    this.gridType = GridType.square,
    this.cellSize = 32.0,
    this.mapOffsetX = 220.0,
    this.mapOffsetY = 60.0,
  }) {
    _build();
  }

  /// Factory creating a path builder from a [GameState].
  factory TerritoryPathBuilder.fromGameState(
    GameState state, {
    double cellSize = 32.0,
    double mapOffsetX = 220.0,
    double mapOffsetY = 60.0,
  }) {
    final GridType gridType = state.territories.isNotEmpty
        ? state.territories.first.gridType
        : state.config.gridType;
    return TerritoryPathBuilder(
      territories: state.territories,
      gridType: gridType,
      cellSize: cellSize,
      mapOffsetX: mapOffsetX,
      mapOffsetY: mapOffsetY,
    );
  }

  /// Territories to generate geometries for.
  final List<Territory> territories;

  /// Grid geometry type (square or hex).
  final GridType gridType;

  /// Dimension of a single cell in world coordinates.
  final double cellSize;

  /// World X origin offset.
  final double mapOffsetX;

  /// World Y origin offset.
  final double mapOffsetY;

  final Map<int, Path> _territoryPaths = <int, Path>{};
  final Map<int, Path> _perimeterPaths = <int, Path>{};
  final Map<(int, int), Path> _sharedBorderPaths = <(int, int), Path>{};
  final Map<int, Offset> _centroids = <int, Offset>{};
  final Map<int, Rect> _bounds = <int, Rect>{};
  Rect _mapBounds = Rect.zero;

  /// Bounding rectangle encompassing the entire playable map.
  Rect get mapBounds => _mapBounds;

  /// Returns the cached fill/clip [Path] for [territoryId].
  Path pathOf(int territoryId) => _territoryPaths[territoryId] ?? Path();

  /// Returns the cached stroke [Path] of the outer perimeter for [territoryId].
  Path perimeterOf(int territoryId) => _perimeterPaths[territoryId] ?? Path();

  /// Returns the cached open polyline [Path] of all edges shared between
  /// territory [a] and territory [b]. Returns an empty path if [a] and [b]
  /// are not adjacent.
  Path sharedBorder(int a, int b) {
    final (int, int) key = a < b ? (a, b) : (b, a);
    return _sharedBorderPaths[key] ?? Path();
  }

  /// Returns the visual center / pole of inaccessibility for [territoryId].
  ///
  /// Guarantees that the point lies strictly inside the territory polygon,
  /// even for concave, C-shaped, or narrow territory shapes.
  Offset centroidOf(int territoryId) =>
      _centroids[territoryId] ?? Offset.zero;

  /// Returns the bounding box of [territoryId].
  Rect boundsOf(int territoryId) => _bounds[territoryId] ?? Rect.zero;

  /// Returns the territory ID containing [worldPoint], or `null` if none.
  int? territoryAt(Offset worldPoint) {
    for (final Territory t in territories) {
      final Rect? b = _bounds[t.id];
      if (b != null && b.contains(worldPoint)) {
        final Path? path = _territoryPaths[t.id];
        if (path != null && path.contains(worldPoint)) {
          return t.id;
        }
      }
    }
    return null;
  }

  /// Converts a grid cell `(col, row)` to its pixel center.
  Offset cellCenter(int col, int row) {
    if (gridType == GridType.square) {
      return Offset(
        mapOffsetX + col * cellSize + cellSize / 2.0,
        mapOffsetY + row * cellSize + cellSize / 2.0,
      );
    } else {
      final double radius = cellSize / 2.0;
      final double colSpacing = math.sqrt(3.0) * radius;
      final double rowSpacing = 1.5 * radius;
      return Offset(
        mapOffsetX + col * colSpacing + colSpacing / 2.0,
        mapOffsetY +
            row * rowSpacing +
            radius +
            (col % 2 == 1 ? rowSpacing / 2.0 : 0.0),
      );
    }
  }

  /// Returns the closed polygon [Path] for a single cell `(col, row)`.
  Path cellPath(int col, int row) {
    final List<Offset> vertices = cellVertices(col, row);
    final Path path = Path();
    if (vertices.isEmpty) return path;
    path.moveTo(vertices.first.dx, vertices.first.dy);
    for (int i = 1; i < vertices.length; i++) {
      path.lineTo(vertices[i].dx, vertices[i].dy);
    }
    path.close();
    return path;
  }

  /// Returns the vertices of cell `(col, row)` in clockwise order.
  List<Offset> cellVertices(int col, int row) {
    final Offset center = cellCenter(col, row);
    if (gridType == GridType.square) {
      final double s = cellSize / 2.0;
      return <Offset>[
        Offset(center.dx - s, center.dy - s),
        Offset(center.dx + s, center.dy - s),
        Offset(center.dx + s, center.dy + s),
        Offset(center.dx - s, center.dy + s),
      ];
    } else {
      final double radius = cellSize / 2.0;
      final List<Offset> vertices = <Offset>[];
      for (int i = 0; i < 6; i++) {
        final double angleRad = (math.pi / 180.0) * (60.0 * i - 90.0);
        vertices.add(
          Offset(
            center.dx + radius * math.cos(angleRad),
            center.dy + radius * math.sin(angleRad),
          ),
        );
      }
      return vertices;
    }
  }

  void _build() {
    _territoryPaths.clear();
    _perimeterPaths.clear();
    _sharedBorderPaths.clear();
    _centroids.clear();
    _bounds.clear();

    if (territories.isEmpty) {
      _mapBounds = Rect.zero;
      return;
    }

    // Lookup: (col, row) -> territoryId
    final Map<(int, int), int> cellOwnerMap = <(int, int), int>{};
    for (final Territory t in territories) {
      for (final Point c in t.cells) {
        cellOwnerMap[(c.x.round(), c.y.round())] = t.id;
      }
    }

    Rect? totalBounds;

    for (final Territory t in territories) {
      final Path fullPath = Path();
      final Path perimeterPath = Path();

      for (final Point c in t.cells) {
        final int col = c.x.round();
        final int row = c.y.round();

        // 1. Add cell polygon to territory fill path
        final Path cPath = cellPath(col, row);
        fullPath.addPath(cPath, Offset.zero);

        // 2. Identify boundary edges and add to perimeter / shared borders
        final List<Offset> verts = cellVertices(col, row);
        final int edgeCount = verts.length;
        final List<(int, int)> neighborDirs = gridType == GridType.square
            ? SquareGrid.fourDirections
            : HexGrid.directionsForColumn(col);

        for (int i = 0; i < edgeCount; i++) {
          final Offset p1 = verts[i];
          final Offset p2 = verts[(i + 1) % edgeCount];
          final Offset edgeMid = Offset((p1.dx + p2.dx) / 2.0, (p1.dy + p2.dy) / 2.0);

          // Find the neighbor cell facing this edge (closest neighbor center to edge midpoint)
          (int, int)? facingNeighbor;
          double bestDist = double.infinity;
          for (final (int dc, int dr) in neighborDirs) {
            final Offset nCenter = cellCenter(col + dc, row + dr);
            final double dist = (nCenter - edgeMid).distanceSquared;
            if (dist < bestDist) {
              bestDist = dist;
              facingNeighbor = (col + dc, row + dr);
            }
          }

          final int? neighborOwner = facingNeighbor != null
              ? cellOwnerMap[facingNeighbor]
              : null;

          if (neighborOwner != t.id) {
            // This is an external perimeter edge
            perimeterPath.moveTo(p1.dx, p1.dy);
            perimeterPath.lineTo(p2.dx, p2.dy);

            // If neighbor belongs to another known territory, add to sharedBorder(t.id, neighborOwner)
            if (neighborOwner != null && neighborOwner >= 0) {
              final (int, int) pairKey = t.id < neighborOwner
                  ? (t.id, neighborOwner)
                  : (neighborOwner, t.id);

              final Path borderPath =
                  _sharedBorderPaths.putIfAbsent(pairKey, Path.new);
              borderPath.moveTo(p1.dx, p1.dy);
              borderPath.lineTo(p2.dx, p2.dy);
            }
          }
        }
      }

      _territoryPaths[t.id] = fullPath;
      _perimeterPaths[t.id] = perimeterPath;

      final Rect b = fullPath.getBounds();
      _bounds[t.id] = b;
      totalBounds = totalBounds == null ? b : totalBounds.expandToInclude(b);

      _centroids[t.id] = _computeCentroid(t, cellOwnerMap);
    }

    _mapBounds = totalBounds ?? Rect.zero;
  }

  /// Calculates visual pole of inaccessibility (cell deepest inside the territory).
  Offset _computeCentroid(
    Territory territory,
    Map<(int, int), int> cellOwnerMap,
  ) {
    final List<Point> cells = territory.cells;
    if (cells.isEmpty) {
      return Offset(territory.center.x, territory.center.y);
    }
    if (cells.length == 1) {
      return cellCenter(cells.first.x.round(), cells.first.y.round());
    }

    final Set<(int, int)> myCells = <(int, int)>{
      for (final Point c in cells) (c.x.round(), c.y.round()),
    };

    // Calculate boundary cells (cells in territory that touch exterior or other territory)
    final Map<(int, int), int> distMap = <(int, int), int>{};
    final Queue<(int, int)> queue = Queue<(int, int)>();

    for (final (int, int) c in myCells) {
      final List<(int, int)> dirs = gridType == GridType.square
          ? SquareGrid.fourDirections
          : HexGrid.directionsForColumn(c.$1);

      bool isBorder = false;
      for (final (int dc, int dr) in dirs) {
        final (int, int) n = (c.$1 + dc, c.$2 + dr);
        if (!myCells.contains(n)) {
          isBorder = true;
          break;
        }
      }

      if (isBorder) {
        distMap[c] = 1;
        queue.add(c);
      }
    }

    // Multi-source BFS inward to find cell farthest from any boundary
    while (queue.isNotEmpty) {
      final (int, int) curr = queue.removeFirst();
      final int currDist = distMap[curr]!;

      final List<(int, int)> dirs = gridType == GridType.square
          ? SquareGrid.fourDirections
          : HexGrid.directionsForColumn(curr.$1);

      for (final (int dc, int dr) in dirs) {
        final (int, int) n = (curr.$1 + dc, curr.$2 + dr);
        if (myCells.contains(n) && !distMap.containsKey(n)) {
          distMap[n] = currDist + 1;
          queue.add(n);
        }
      }
    }

    int maxDist = 0;
    for (final int d in distMap.values) {
      if (d > maxDist) maxDist = d;
    }

    // Arithmetic center of territory cells
    double avgX = 0.0;
    double avgY = 0.0;
    for (final Point c in cells) {
      final Offset pt = cellCenter(c.x.round(), c.y.round());
      avgX += pt.dx;
      avgY += pt.dy;
    }
    final Offset avgCenter = Offset(avgX / cells.length, avgY / cells.length);

    // Among cells with maxDist, choose the one closest to arithmetic mean
    (int, int) bestCell = myCells.first;
    double bestDistToAvg = double.infinity;

    for (final (int, int) c in myCells) {
      if (distMap[c] == maxDist) {
        final Offset pt = cellCenter(c.$1, c.$2);
        final double d = (pt - avgCenter).distanceSquared;
        if (d < bestDistToAvg) {
          bestDistToAvg = d;
          bestCell = c;
        }
      }
    }

    return cellCenter(bestCell.$1, bestCell.$2);
  }
}
