import 'package:client_flutter/game/models/point.dart';

/// Represents a discrete grid cell in square or hexagonal coordinates.
class Cell {
  const Cell({
    required this.q,
    required this.r,
    this.x = 0.0,
    this.y = 0.0,
    this.territoryId = -1,
  });

  /// Column coordinate (`col` in square/odd-q hex grids).
  final int q;

  /// Row coordinate (`row` in square/odd-q hex grids).
  final int r;

  /// Pixel X center of the cell.
  final double x;

  /// Pixel Y center of the cell.
  final double y;

  /// Assigned territory ID (`-1` if unassigned, `-2` if masked out).
  final int territoryId;

  int get col => q;
  int get row => r;

  Point toGridPoint() => Point(q.toDouble(), r.toDouble());
  Point toPixelPoint() => Point(x, y);

  Cell copyWith({
    int? q,
    int? r,
    double? x,
    double? y,
    int? territoryId,
  }) {
    return Cell(
      q: q ?? this.q,
      r: r ?? this.r,
      x: x ?? this.x,
      y: y ?? this.y,
      territoryId: territoryId ?? this.territoryId,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is Cell &&
        other.q == q &&
        other.r == r &&
        other.x == x &&
        other.y == y &&
        other.territoryId == territoryId;
  }

  @override
  int get hashCode => Object.hash(q, r, x, y, territoryId);

  @override
  String toString() =>
      'Cell(q: $q, r: $r, x: $x, y: $y, territoryId: $territoryId)';
}
