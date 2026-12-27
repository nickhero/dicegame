import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:flutter/material.dart';

/// Live liquid tug-of-war balance bar between attacker and defender (Ticket 05.5, FX #4).
class TugOfWarBar extends StatelessWidget {
  const TugOfWarBar({
    required this.attackerScore,
    required this.defenderScore,
    required this.attackerColor,
    required this.defenderColor,
    super.key,
    this.height = 8.0,
    this.isVerdict = false,
    this.attackerWon = false,
  });

  final int attackerScore;
  final int defenderScore;
  final Color attackerColor;
  final Color defenderColor;
  final double height;
  final bool isVerdict;
  final bool attackerWon;

  @override
  Widget build(BuildContext context) {
    double ratio;
    if (isVerdict) {
      ratio = attackerWon ? 0.95 : 0.05;
    } else {
      final int total = attackerScore + defenderScore;
      if (total <= 0) {
        ratio = 0.5;
      } else {
        ratio = (attackerScore / total).clamp(0.08, 0.92);
      }
    }

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0.5, end: ratio),
      duration: isVerdict ? AppDurations.medium : AppDurations.short,
      curve: isVerdict ? Curves.elasticOut : Curves.easeOutCubic,
      builder: (BuildContext context, double currentRatio, _) {
        return ClipRRect(
          borderRadius: BorderRadius.circular(Radii.chip),
          child: SizedBox(
            height: height,
            child: CustomPaint(
              painter: _TugOfWarPainter(
                ratio: currentRatio,
                attackerColor: attackerColor,
                defenderColor: defenderColor,
              ),
              size: Size.infinite,
            ),
          ),
        );
      },
    );
  }
}

class _TugOfWarPainter extends CustomPainter {
  const _TugOfWarPainter({
    required this.ratio,
    required this.attackerColor,
    required this.defenderColor,
  });

  final double ratio;
  final Color attackerColor;
  final Color defenderColor;

  @override
  void paint(Canvas canvas, Size size) {
    final double splitX = size.width * ratio;

    // 1. Attacker half (left)
    final Rect leftRect = Rect.fromLTWH(0.0, 0.0, splitX, size.height);
    final Paint leftPaint = Paint()
      ..shader = LinearGradient(
        colors: <Color>[
          attackerColor.withValues(alpha: 0.8),
          attackerColor,
        ],
      ).createShader(leftRect);
    canvas.drawRect(leftRect, leftPaint);

    // 2. Defender half (right)
    final Rect rightRect = Rect.fromLTWH(splitX, 0.0, size.width - splitX, size.height);
    final Paint rightPaint = Paint()
      ..shader = LinearGradient(
        colors: <Color>[
          defenderColor,
          defenderColor.withValues(alpha: 0.8),
        ],
      ).createShader(rightRect);
    canvas.drawRect(rightRect, rightPaint);

    // 3. Glowing split seam (3 dp wide white glow)
    final Paint seamPaint = Paint()
      ..color = Colors.white
      ..strokeWidth = 2.0
      ..style = PaintingStyle.stroke;
    canvas.drawLine(
      Offset(splitX, 0.0),
      Offset(splitX, size.height),
      seamPaint,
    );
  }

  @override
  bool shouldRepaint(_TugOfWarPainter oldDelegate) {
    return oldDelegate.ratio != ratio ||
        oldDelegate.attackerColor != attackerColor ||
        oldDelegate.defenderColor != defenderColor;
  }
}
