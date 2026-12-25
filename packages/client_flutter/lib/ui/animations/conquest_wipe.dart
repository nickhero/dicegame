import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/palette.dart';

/// Paints the Border Ink Wipe conquest effect (FX Cookbook #5, Ticket 06.3).
void paintInkWipe(
  Canvas canvas,
  Path tile,
  Offset origin,
  double t,
  PlayerRamp from,
  PlayerRamp to, {
  bool reduceMotion = false,
}) {
  if (reduceMotion) {
    // Graceful fallback under reduceMotion: simple smooth crossfade
    final oldPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [from.base, from.deep],
      ).createShader(tile.getBounds())
      ..color = Colors.white.withValues(alpha: 1.0 - t);
    canvas.drawPath(tile, oldPaint);

    final newPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [to.base, to.deep],
      ).createShader(tile.getBounds())
      ..color = Colors.white.withValues(alpha: t);
    canvas.drawPath(tile, newPaint);
    return;
  }

  final bounds = tile.getBounds();
  final maxRadius = [
    bounds.topLeft,
    bounds.topRight,
    bounds.bottomLeft,
    bounds.bottomRight,
  ].map((corner) => (corner - origin).distance).reduce(math.max);

  final r = maxRadius * Curves.easeOutCubic.transform(t.clamp(0.0, 1.0));

  canvas.save();
  canvas.clipPath(tile);

  // 1. Old owner base gradient underneath
  final oldPaint = Paint()
    ..shader = LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [from.base, from.deep],
    ).createShader(bounds);
  canvas.drawPath(tile, oldPaint);

  // 2. Organic ink blob expanding from shared border midpoint
  if (r > 0.1) {
    final blob = Path();
    const int segments = 40;
    for (int i = 0; i <= segments; i++) {
      final angle = (i / segments) * 2 * math.pi;
      final wobble = 1.0 +
          (0.06 * math.sin((angle * 5.0) + (t * 9.0))) +
          (0.04 * math.sin((angle * 9.0) - (t * 13.0)));
      final p = origin + Offset(math.cos(angle), math.sin(angle)) * (r * wobble);
      if (i == 0) {
        blob.moveTo(p.dx, p.dy);
      } else {
        blob.lineTo(p.dx, p.dy);
      }
    }
    blob.close();

    canvas.save();
    canvas.clipPath(blob);
    final newPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [to.base, to.deep],
      ).createShader(bounds);
    canvas.drawPath(tile, newPaint);
    canvas.restore();

    // 3. Leading edge highlight ring
    if (t < 0.98) {
      final strokePaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.0
        ..color = to.light.withValues(alpha: (1.0 - t).clamp(0.0, 1.0) * 0.9)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.0);
      canvas.drawPath(blob, strokePaint);
    }
  }

  canvas.restore();
}

/// Active conquest wipe animation model.
class ActiveConquestWipe {
  ActiveConquestWipe({
    required this.territoryId,
    required this.tilePath,
    required this.origin,
    required this.fromRamp,
    required this.toRamp,
    this.duration = const Duration(milliseconds: 460),
  });

  final int territoryId;
  final Path tilePath;
  final Offset origin;
  final PlayerRamp fromRamp;
  final PlayerRamp toRamp;
  final Duration duration;
  double progress = 0.0;
  bool isCompleted = false;
}
