import 'dart:math' as math;

import 'package:client_flutter/game/models/enums.dart';

export 'package:client_flutter/game/models/enums.dart' show MapShape;

/// Returns a 2D boolean mask `[rows][cols]` where `true` indicates a valid land cell.
///
/// Mirrors `getShapeMask` in `packages/shared/src/game/MapShapes.ts`.
List<List<bool>> getShapeMask(
  MapShape shape,
  int cols,
  int rows,
) {
  final List<List<bool>> mask = List<List<bool>>.generate(
    rows,
    (_) => List<bool>.filled(cols, false),
  );

  switch (shape) {
    case MapShape.rectangle:
      for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
          mask[r][c] = true;
        }
      }

    case MapShape.diamond:
      final double cx = (cols - 1) / 2.0;
      final double cy = (rows - 1) / 2.0;
      final int maxDist = (math.min(cols, rows) / 2.0).floor();
      final double aspect = cols / rows;
      for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
          final double dist = (c - cx).abs() / aspect + (r - cy).abs();
          mask[r][c] = dist <= maxDist;
        }
      }

    case MapShape.ring:
      final double cx = (cols - 1) / 2.0;
      final double cy = (rows - 1) / 2.0;
      final double outerRadius = math.min(cols, rows) / 2.0;
      final double innerRadius = outerRadius * 0.3;
      for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
          final double dx = (c - cx) / (cols / 2.0);
          final double dy = (r - cy) / (rows / 2.0);
          final double normalizedDist = math.sqrt(dx * dx + dy * dy);
          final double dist = normalizedDist * outerRadius;
          mask[r][c] = dist >= innerRadius && dist <= outerRadius;
        }
      }

    case MapShape.continent:
      final int splitCol = (cols * 0.4).floor();
      final int gapLeft = splitCol - 1;
      final int gapRight = splitCol;
      final int bridgeMidRow = (rows / 2.0).floor();

      for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
          final bool inLeft = c < gapLeft;
          final bool inRight = c > gapRight;
          final bool inBridge = c >= gapLeft &&
              c <= gapRight &&
              r >= bridgeMidRow - 1 &&
              r <= bridgeMidRow;
          mask[r][c] = inLeft || inRight || inBridge;
        }
      }

    case MapShape.islands:
      final double rx = cols * 0.19;
      final double ry = rows * 0.19;
      final List<(double, double)> centers = <(double, double)>[
        (cols * 0.28, rows * 0.28),
        (cols * 0.72, rows * 0.28),
        (cols * 0.28, rows * 0.72),
        (cols * 0.72, rows * 0.72),
      ];

      for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
          for (final (double cx, double cy) in centers) {
            final double dx = (c - cx) / rx;
            final double dy = (r - cy) / ry;
            if (dx * dx + dy * dy <= 1.0) {
              mask[r][c] = true;
              break;
            }
          }
        }
      }

      final int nRow = (rows * 0.28).round();
      final int sRow = (rows * 0.72).round();
      final int wCol = (cols * 0.28).round();
      final int eCol = (cols * 0.72).round();

      // North bridge (NW <-> NE)
      for (int c = wCol; c <= eCol; c++) {
        mask[nRow][c] = true;
        if (nRow + 1 < rows) mask[nRow + 1][c] = true;
      }
      // South bridge (SW <-> SE)
      for (int c = wCol; c <= eCol; c++) {
        mask[sRow][c] = true;
        if (sRow - 1 >= 0) mask[sRow - 1][c] = true;
      }
      // West bridge (NW <-> SW)
      for (int r = nRow; r <= sRow; r++) {
        mask[r][wCol] = true;
        if (wCol + 1 < cols) mask[r][wCol + 1] = true;
      }
      // East bridge (NE <-> SE)
      for (int r = nRow; r <= sRow; r++) {
        mask[r][eCol] = true;
        if (eCol - 1 >= 0) mask[r][eCol - 1] = true;
      }
  }

  return mask;
}
