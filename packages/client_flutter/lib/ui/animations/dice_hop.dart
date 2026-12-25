import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../game/painters/dice_sprite_atlas.dart';
import '../theme/palette.dart';

/// Evaluates position, non-uniform scale, and rotation for a hopping die (FX Cookbook #6).
({Offset pos, double sx, double sy, double rot}) hopFrame(
  Offset from,
  Offset to,
  double t, {
  double arcHeight = 26.0,
}) {
  final clampedT = t.clamp(0.0, 1.0);
  final e = Curves.easeInOutSine.transform(clampedT);
  // Parabolic flight trajectory
  final pos = Offset.lerp(from, to, e)! - Offset(0, arcHeight * 4.0 * e * (1.0 - e));

  double sx = 1.0;
  double sy = 1.0;

  if (clampedT < 0.85) {
    // Airborne stretch along velocity vector
    final v = 1.0 - (2.0 * e - 1.0).abs();
    sx = 1.0 - (0.10 * v);
    sy = 1.0 + (0.14 * v);
  } else {
    // Landing squash & recovery
    final k = (clampedT - 0.85) / 0.15;
    final squash = math.sin(k * math.pi);
    sx = 1.0 + (0.18 * squash);
    sy = 1.0 - (0.22 * squash);
  }

  final rot = (1.0 - e) * 0.6; // Subtle spin that unwinds
  return (pos: pos, sx: sx, sy: sy, rot: rot);
}

/// Represents an active multi-die hopping sequence across borders.
class ActiveDiceHop {
  ActiveDiceHop({
    required this.from,
    required this.to,
    required this.diceCount,
    required this.ramp,
    this.perDieDurationMs = 320,
    this.staggerMs = 45,
  });

  final Offset from;
  final Offset to;
  final int diceCount;
  final PlayerRamp ramp;
  final int perDieDurationMs;
  final int staggerMs;

  double elapsedMs = 0.0;
  bool isCompleted = false;

  int get totalDurationMs => perDieDurationMs + (diceCount - 1) * staggerMs;

  void update(double deltaMs) {
    elapsedMs += deltaMs;
    if (elapsedMs >= totalDurationMs) {
      isCompleted = true;
    }
  }

  void paint(Canvas canvas, {double dieSize = 18.0}) {
    if (isCompleted) return;

    for (int i = 0; i < diceCount; i++) {
      final startMs = i * staggerMs;
      final dieElapsed = elapsedMs - startMs;
      if (dieElapsed < 0 || dieElapsed > perDieDurationMs) continue;

      final t = dieElapsed / perDieDurationMs;
      final frame = hopFrame(from, to, t);

      canvas.save();
      canvas.translate(frame.pos.dx, frame.pos.dy);
      canvas.rotate(frame.rot);
      canvas.scale(frame.sx, frame.sy);

      final rect = Rect.fromCenter(
        center: Offset.zero,
        width: dieSize,
        height: dieSize,
      );
      paintCeramicDie(canvas, ramp, 1, rect);
      canvas.restore();
    }
  }
}
