import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/point.dart';

/// 3D cube coordinate `(x, y, z)` with invariant `x + y + z == 0`.
class CubeCoord {
  const CubeCoord(this.x, this.y, this.z) : assert(x + y + z == 0);

  final int x;
  final int y;
  final int z;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is CubeCoord && other.x == x && other.y == y && other.z == z;
  }

  @override
  int get hashCode => Object.hash(x, y, z);

  @override
  String toString() => 'CubeCoord($x, $y, $z)';
}

/// 2D axial hex coordinate `(q, r)`.
class AxialCoord {
  const AxialCoord(this.q, this.r);

  final int q;
  final int r;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AxialCoord && other.q == q && other.r == r;
  }

  @override
  int get hashCode => Object.hash(q, r);

  @override
  String toString() => 'AxialCoord($q, $r)';
}

/// Square grid coordinate conversions and neighbor offsets.
abstract final class SquareGrid {
  /// 4-connected cardinal neighbor offsets `(dc, dr)` matching TypeScript `SQUARE_DIRS`.
  static const List<(int, int)> fourDirections = <(int, int)>[
    (0, -1),
    (0, 1),
    (-1, 0),
    (1, 0),
  ];

  /// 8-connected cardinal + diagonal neighbor offsets `(dc, dr)`.
  static const List<(int, int)> eightDirections = <(int, int)>[
    (0, -1),
    (0, 1),
    (-1, 0),
    (1, 0),
    (-1, -1),
    (1, -1),
    (-1, 1),
    (1, 1),
  ];

  /// Returns the 4 orthogonal neighbor coordinates `(col, row)`.
  static List<(int, int)> neighbors4(int col, int row) {
    return <(int, int)>[
      for (final (int dc, int dr) in fourDirections) (col + dc, row + dr),
    ];
  }

  /// Returns the 8 orthogonal + diagonal neighbor coordinates `(col, row)`.
  static List<(int, int)> neighbors8(int col, int row) {
    return <(int, int)>[
      for (final (int dc, int dr) in eightDirections) (col + dc, row + dr),
    ];
  }

  /// Converts a square grid cell `(col, row)` to its pixel center.
  static Point cellToPixel(int col, int row) {
    return Point(
      mapOffsetX + col * cellSize + cellSize / 2.0,
      mapOffsetY + row * cellSize + cellSize / 2.0,
    );
  }

  /// Converts a pixel point `(x, y)` to square grid coordinates `(col, row)`.
  static (int, int) pixelToCell(double x, double y) {
    final int col = ((x - mapOffsetX) / cellSize).floor();
    final int row = ((y - mapOffsetY) / cellSize).floor();
    return (col, row);
  }
}

/// Odd-q vertical column-offset hexagonal grid coordinate system.
abstract final class HexGrid {
  /// 6-neighbor offsets `(dc, dr)` for even columns (`col % 2 == 0`),
  /// matching TypeScript `HEX_DIRS_EVEN`.
  static const List<(int, int)> evenColumnDirections = <(int, int)>[
    (-1, 0),
    (1, 0),
    (-1, -1),
    (1, -1),
    (0, -1),
    (0, 1),
  ];

  /// 6-neighbor offsets `(dc, dr)` for odd columns (`col % 2 != 0`),
  /// matching TypeScript `HEX_DIRS_ODD`.
  static const List<(int, int)> oddColumnDirections = <(int, int)>[
    (-1, 0),
    (1, 0),
    (-1, 1),
    (1, 1),
    (0, -1),
    (0, 1),
  ];

  /// Returns the 6 neighbor direction offsets `(dc, dr)` for column [col].
  static List<(int, int)> directionsForColumn(int col) {
    return col.isEven ? evenColumnDirections : oddColumnDirections;
  }

  /// Returns the 6 neighbor coordinates `(col, row)` in odd-q offset coordinates.
  static List<(int, int)> neighbors6(int col, int row) {
    return <(int, int)>[
      for (final (int dc, int dr) in directionsForColumn(col))
        (col + dc, row + dr),
    ];
  }

  /// Converts odd-q offset `(col, row)` to pixel center, matching TypeScript `hexCellToPixel`.
  static Point cellToPixel(int col, int row) {
    const double radius = cellSize / 2.0;
    final double colSpacing = math.sqrt(3.0) * radius;
    const double rowSpacing = 1.5 * radius;
    return Point(
      mapOffsetX + col * colSpacing + colSpacing / 2.0,
      mapOffsetY +
          row * rowSpacing +
          radius +
          (col % 2 == 1 ? rowSpacing / 2.0 : 0.0),
    );
  }

  /// Converts odd-q offset coordinates `(col, row)` to axial `(q, r)`.
  static AxialCoord offsetToAxial(int col, int row) {
    final int q = col;
    final int r = row - ((col - (col & 1)) >> 1);
    return AxialCoord(q, r);
  }

  /// Converts axial `(q, r)` back to odd-q offset coordinates `(col, row)`.
  static (int, int) axialToOffset(AxialCoord axial) {
    final int col = axial.q;
    final int row = axial.r + ((axial.q - (axial.q & 1)) >> 1);
    return (col, row);
  }

  /// Converts odd-q offset coordinates `(col, row)` to cube coordinates `(x, y, z)`.
  static CubeCoord offsetToCube(int col, int row) {
    final AxialCoord axial = offsetToAxial(col, row);
    final int x = axial.q;
    final int z = axial.r;
    final int y = -x - z;
    return CubeCoord(x, y, z);
  }

  /// Converts cube coordinates `(x, y, z)` to odd-q offset coordinates `(col, row)`.
  static (int, int) cubeToOffset(CubeCoord cube) {
    return axialToOffset(AxialCoord(cube.x, cube.z));
  }

  /// Computes hex grid distance between two odd-q offset cells.
  static int distance(int colA, int rowA, int colB, int rowB) {
    final CubeCoord a = offsetToCube(colA, rowA);
    final CubeCoord b = offsetToCube(colB, rowB);
    return ((a.x - b.x).abs() + (a.y - b.y).abs() + (a.z - b.z).abs()) ~/ 2;
  }
}

/// Unified grid system facade dispatching on [GridType].
abstract final class GridSystem {
  /// Returns neighbor offset vectors `(dc, dr)` for [gridType] at column [col].
  static List<(int, int)> directionsFor(GridType gridType, int col) {
    return switch (gridType) {
      GridType.square => SquareGrid.fourDirections,
      GridType.hex => HexGrid.directionsForColumn(col),
    };
  }

  /// Converts cell `(col, row)` to pixel center for [gridType].
  static Point cellToPixel(GridType gridType, int col, int row) {
    return switch (gridType) {
      GridType.square => SquareGrid.cellToPixel(col, row),
      GridType.hex => HexGrid.cellToPixel(col, row),
    };
  }
}
