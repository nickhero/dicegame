import 'dart:math' as math;

import 'package:flutter/widgets.dart';

/// Accessible vector sigil builders for players 0..7 and neutral (DS §2.4).
abstract final class PlayerSigils {
  /// Returns the Unicode sigil character for [playerIndex].
  static String sigilChar(int playerIndex) {
    switch (playerIndex) {
      case 0:
        return '◆';
      case 1:
        return '▲';
      case 2:
        return '●';
      case 3:
        return '■';
      case 4:
        return '✦';
      case 5:
        return '⬢';
      case 6:
        return '✚';
      case 7:
        return '◐';
      default:
        return '○';
    }
  }

  /// Builds a scalable vector [Path] for the player's unique sigil.
  static Path sigilPath(
    int playerIndex, {
    Offset center = Offset.zero,
    double radius = 10.0,
  }) {
    final Path path = Path();
    final double r = radius;

    switch (playerIndex) {
      case 0: // 0: Diamond ◆
        path
          ..moveTo(center.dx, center.dy - r)
          ..lineTo(center.dx + r * 0.85, center.dy)
          ..lineTo(center.dx, center.dy + r)
          ..lineTo(center.dx - r * 0.85, center.dy)
          ..close();
      case 1: // 1: Triangle ▲
        path
          ..moveTo(center.dx, center.dy - r)
          ..lineTo(center.dx + r * 0.88, center.dy + r * 0.65)
          ..lineTo(center.dx - r * 0.88, center.dy + r * 0.65)
          ..close();
      case 2: // 2: Circle ●
        path.addOval(Rect.fromCircle(center: center, radius: r * 0.78));
      case 3: // 3: Square ■
        path.addRect(
          Rect.fromCenter(center: center, width: r * 1.35, height: r * 1.35),
        );
      case 4: // 4: Star ✦
        const int points = 4;
        for (int i = 0; i < points * 2; i++) {
          final double currentR = i.isEven ? r : r * 0.42;
          final double angle = -math.pi / 2 + (i * math.pi / points);
          final double x = center.dx + math.cos(angle) * currentR;
          final double y = center.dy + math.sin(angle) * currentR;
          if (i == 0) {
            path.moveTo(x, y);
          } else {
            path.lineTo(x, y);
          }
        }
        path.close();
      case 5: // 5: Hexagon ⬢
        for (int i = 0; i < 6; i++) {
          final double angle = -math.pi / 2 + (i * math.pi / 3);
          final double x = center.dx + math.cos(angle) * r * 0.85;
          final double y = center.dy + math.sin(angle) * r * 0.85;
          if (i == 0) {
            path.moveTo(x, y);
          } else {
            path.lineTo(x, y);
          }
        }
        path.close();
      case 6: // 6: Cross ✚
        final double w = r * 0.42;
        final double l = r * 0.92;
        path
          ..moveTo(center.dx - w / 2, center.dy - l)
          ..lineTo(center.dx + w / 2, center.dy - l)
          ..lineTo(center.dx + w / 2, center.dy - w / 2)
          ..lineTo(center.dx + l, center.dy - w / 2)
          ..lineTo(center.dx + l, center.dy + w / 2)
          ..lineTo(center.dx + w / 2, center.dy + w / 2)
          ..lineTo(center.dx + w / 2, center.dy + l)
          ..lineTo(center.dx - w / 2, center.dy + l)
          ..lineTo(center.dx - w / 2, center.dy + w / 2)
          ..lineTo(center.dx - l, center.dy + w / 2)
          ..lineTo(center.dx - l, center.dy - w / 2)
          ..lineTo(center.dx - w / 2, center.dy - w / 2)
          ..close();
      case 7: // 7: Half-moon ◐
        path.addArc(
          Rect.fromCircle(center: center, radius: r * 0.80),
          -math.pi / 2,
          math.pi,
        );
        path.close();
      default: // Neutral: Ring ○
        path.addOval(Rect.fromCircle(center: center, radius: r * 0.78));
    }

    return path;
  }
}
