/// Pure Dart 2D coordinate model.
class Point {
  const Point(this.x, this.y);

  final double x;
  final double y;

  Point copyWith({double? x, double? y}) {
    return Point(x ?? this.x, y ?? this.y);
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is Point && other.x == x && other.y == y;
  }

  @override
  int get hashCode => Object.hash(x, y);

  @override
  String toString() => 'Point($x, $y)';
}
