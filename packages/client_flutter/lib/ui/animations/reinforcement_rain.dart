import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../game/painters/dice_sprite_atlas.dart';
import '../theme/palette.dart';

/// Single falling reinforcement die.
class FallingReinforcementDie {
  FallingReinforcementDie({
    required this.targetPos,
    required this.startDelayMs,
    required this.ramp,
    this.fallDurationMs = 280,
    this.dropHeight = 60.0,
  });

  final Offset targetPos;
  final int startDelayMs;
  final PlayerRamp ramp;
  final int fallDurationMs;
  final double dropHeight;

  bool landed = false;

  void paint(Canvas canvas, double elapsedMs, {double dieSize = 18.0}) {
    final tDie = elapsedMs - startDelayMs;
    if (tDie < 0) return;

    if (tDie >= fallDurationMs) {
      landed = true;
      return;
    }

    final t = (tDie / fallDurationMs).clamp(0.0, 1.0);
    // Gravity acceleration with one bounce
    final yProgress = Curves.bounceOut.transform(t);
    final currentY = targetPos.dy - dropHeight * (1.0 - yProgress);

    canvas.save();
    canvas.translate(targetPos.dx, currentY);

    final rect = Rect.fromCenter(
      center: Offset.zero,
      width: dieSize,
      height: dieSize,
    );
    paintCeramicDie(canvas, ramp, 1, rect);
    canvas.restore();
  }
}

/// Orchestrates turn-end reinforcement rain onto territories (Ticket 06.3).
class ActiveReinforcementRain {
  ActiveReinforcementRain({
    required List<Offset> territoryTargets,
    required PlayerRamp ramp,
    int staggerMs = 55,
  }) {
    // Compress stagger if too many dice would exceed 1.6 seconds total
    final totalDice = territoryTargets.length;
    final int effectiveStagger = totalDice > 20
        ? math.max(20, (1600 ~/ totalDice))
        : staggerMs;

    for (int i = 0; i < totalDice; i++) {
      dice.add(
        FallingReinforcementDie(
          targetPos: territoryTargets[i],
          startDelayMs: i * effectiveStagger,
          ramp: ramp,
        ),
      );
    }
  }

  final List<FallingReinforcementDie> dice = [];
  double elapsedMs = 0.0;
  bool isCompleted = false;

  void update(double deltaMs) {
    elapsedMs += deltaMs;
    if (dice.every((d) => d.landed)) {
      isCompleted = true;
    }
  }

  void paint(Canvas canvas, {double dieSize = 18.0}) {
    if (isCompleted) return;
    for (final die in dice) {
      die.paint(canvas, elapsedMs, dieSize: dieSize);
    }
  }
}
