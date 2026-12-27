import 'package:client_flutter/game/models/cell.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/point.dart';

/// Represents a map territory owned by a player or unowned (`-1`).
class Territory {
  Territory({
    required this.id,
    this.ownerIndex = -1,
    this.diceCount = 1,
    List<Point>? cells,
    List<Cell>? gridCells,
    Set<int>? neighbors,
    this.center = const Point(0, 0),
    this.powerUp,
    this.gridType = GridType.square,
  })  : cells = cells != null
            ? List<Point>.of(cells)
            : (gridCells != null
                ? gridCells.map((Cell c) => c.toGridPoint()).toList()
                : <Point>[]),
        gridCells = gridCells != null
            ? List<Cell>.of(gridCells)
            : (cells != null
                ? cells
                    .map(
                      (Point p) => Cell(
                        q: p.x.round(),
                        r: p.y.round(),
                        x: p.x,
                        y: p.y,
                        territoryId: id,
                      ),
                    )
                    .toList()
                : <Cell>[]),
        neighbors = neighbors != null ? Set<int>.of(neighbors) : <int>{};

  final int id;
  int ownerIndex;
  int diceCount;
  final List<Point> cells;
  final List<Cell> gridCells;
  final Set<int> neighbors;
  final Point center;
  PowerUpType? powerUp;
  final GridType gridType;

  /// Alias for [ownerIndex] matching `@dicewars/shared`.
  int get owner => ownerIndex;
  set owner(int value) => ownerIndex = value;

  /// Alias for [diceCount] matching `@dicewars/shared`.
  int get dice => diceCount;
  set dice(int value) => diceCount = value;

  /// Returns true if [neighborId] shares a border with this territory.
  bool hasNeighbor(int neighborId) => neighbors.contains(neighborId);

  static const Object _unset = Object();

  Territory copyWith({
    int? id,
    int? ownerIndex,
    int? diceCount,
    List<Point>? cells,
    List<Cell>? gridCells,
    Set<int>? neighbors,
    Point? center,
    Object? powerUp = _unset,
    GridType? gridType,
  }) {
    return Territory(
      id: id ?? this.id,
      ownerIndex: ownerIndex ?? this.ownerIndex,
      diceCount: diceCount ?? this.diceCount,
      cells: cells ?? List<Point>.of(this.cells),
      gridCells: gridCells ??
          (cells != null ? null : List<Cell>.of(this.gridCells)),
      neighbors: neighbors ?? Set<int>.of(this.neighbors),
      center: center ?? this.center,
      powerUp: identical(powerUp, _unset)
          ? this.powerUp
          : powerUp as PowerUpType?,
      gridType: gridType ?? this.gridType,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is Territory &&
        other.id == id &&
        other.ownerIndex == ownerIndex &&
        other.diceCount == diceCount &&
        _pointListEquals(other.cells, cells) &&
        _intSetEquals(other.neighbors, neighbors) &&
        other.center == center &&
        other.powerUp == powerUp &&
        other.gridType == gridType;
  }

  @override
  int get hashCode {
    final List<int> sortedNeighbors = neighbors.toList()..sort();
    return Object.hash(
      id,
      ownerIndex,
      diceCount,
      Object.hashAll(cells),
      Object.hashAll(sortedNeighbors),
      center,
      powerUp,
      gridType,
    );
  }

  @override
  String toString() =>
      'Territory(id: $id, owner: $ownerIndex, dice: $diceCount, '
      'neighbors: $neighbors, powerUp: $powerUp)';
}

bool _pointListEquals(List<Point> a, List<Point> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

bool _intSetEquals(Set<int> a, Set<int> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (final int item in a) {
    if (!b.contains(item)) return false;
  }
  return true;
}
