import 'package:flutter/widgets.dart';

/// Custom vector glyph path builders on a 24-unit grid (DS §6).
abstract final class Glyphs {
  /// Shield glyph path (Power-Up / Defense).
  static Path shield({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    return Path()
      ..moveTo(ox + 4 * sx, oy + 4 * sy)
      ..lineTo(ox + 20 * sx, oy + 4 * sy)
      ..lineTo(ox + 20 * sx, oy + 10 * sy)
      ..quadraticBezierTo(
        ox + 20 * sx,
        oy + 18 * sy,
        ox + 12 * sx,
        oy + 21 * sy,
      )
      ..quadraticBezierTo(
        ox + 4 * sx,
        oy + 18 * sy,
        ox + 4 * sx,
        oy + 10 * sy,
      )
      ..close();
  }

  /// Charge / Lightning glyph path (Power-Up / Extra Attack Dice).
  static Path charge({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    return Path()
      ..moveTo(ox + 13 * sx, oy + 2 * sy)
      ..lineTo(ox + 5 * sx, oy + 13 * sy)
      ..lineTo(ox + 12 * sx, oy + 13 * sy)
      ..lineTo(ox + 11 * sx, oy + 22 * sy)
      ..lineTo(ox + 19 * sx, oy + 11 * sy)
      ..lineTo(ox + 12 * sx, oy + 11 * sy)
      ..close();
  }

  /// Fortify glyph path (Power-Up / Castle Tower).
  static Path fortify({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    return Path()
      ..moveTo(ox + 4 * sx, oy + 20 * sy)
      ..lineTo(ox + 4 * sx, oy + 6 * sy)
      ..lineTo(ox + 7 * sx, oy + 6 * sy)
      ..lineTo(ox + 7 * sx, oy + 10 * sy)
      ..lineTo(ox + 11 * sx, oy + 10 * sy)
      ..lineTo(ox + 11 * sx, oy + 6 * sy)
      ..lineTo(ox + 13 * sx, oy + 6 * sy)
      ..lineTo(ox + 13 * sx, oy + 10 * sy)
      ..lineTo(ox + 17 * sx, oy + 10 * sy)
      ..lineTo(ox + 17 * sx, oy + 6 * sy)
      ..lineTo(ox + 20 * sx, oy + 6 * sy)
      ..lineTo(ox + 20 * sx, oy + 20 * sy)
      ..close();
  }

  /// Reinforce glyph path (Power-Up / Plus Token).
  static Path reinforce({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    const double w = 2.5;
    return Path()
      ..moveTo(ox + (12 - w) * sx, oy + 4 * sy)
      ..lineTo(ox + (12 + w) * sx, oy + 4 * sy)
      ..lineTo(ox + (12 + w) * sx, oy + (12 - w) * sy)
      ..lineTo(ox + 20 * sx, oy + (12 - w) * sy)
      ..lineTo(ox + 20 * sx, oy + (12 + w) * sy)
      ..lineTo(ox + (12 + w) * sx, oy + (12 + w) * sy)
      ..lineTo(ox + (12 + w) * sx, oy + 20 * sy)
      ..lineTo(ox + (12 - w) * sx, oy + 20 * sy)
      ..lineTo(ox + (12 - w) * sx, oy + (12 + w) * sy)
      ..lineTo(ox + 4 * sx, oy + (12 + w) * sy)
      ..lineTo(ox + 4 * sx, oy + (12 - w) * sy)
      ..lineTo(ox + (12 - w) * sx, oy + (12 - w) * sy)
      ..close();
  }

  /// Alliance glyph path (Interlocked Rings).
  static Path alliance({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    final Path p = Path();
    p.addOval(
      Rect.fromCircle(
        center: Offset(ox + 9 * sx, oy + 12 * sy),
        radius: 6 * sx,
      ),
    );
    p.addOval(
      Rect.fromCircle(
        center: Offset(ox + 15 * sx, oy + 12 * sy),
        radius: 6 * sx,
      ),
    );
    return p;
  }

  /// End Turn glyph path (Hourglass to forward arrow).
  static Path endTurn({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    return Path()
      ..moveTo(ox + 6 * sx, oy + 4 * sy)
      ..lineTo(ox + 18 * sx, oy + 12 * sy)
      ..lineTo(ox + 6 * sx, oy + 20 * sy)
      ..close();
  }

  /// Undo glyph path (Counter-clockwise curved arrow).
  static Path undo({Rect bounds = const Rect.fromLTWH(0, 0, 24, 24)}) {
    final double sx = bounds.width / 24.0;
    final double sy = bounds.height / 24.0;
    final double ox = bounds.left;
    final double oy = bounds.top;

    return Path()
      ..moveTo(ox + 6 * sx, oy + 8 * sy)
      ..lineTo(ox + 2 * sx, oy + 12 * sy)
      ..lineTo(ox + 6 * sx, oy + 16 * sy)
      ..moveTo(ox + 3 * sx, oy + 12 * sy)
      ..lineTo(ox + 13 * sx, oy + 12 * sy)
      ..arcToPoint(
        Offset(ox + 19 * sx, oy + 18 * sy),
        radius: Radius.circular(6 * sx),
      );
  }
}
