import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:flutter/material.dart';

/// Animated rolling odometer score counter for battle rolls (Ticket 05.5, FX #3).
class ScoreCounter extends StatelessWidget {
  const ScoreCounter({
    required this.value,
    super.key,
    this.color = Palette.textPrimary,
    this.bonusModifier,
    this.fontSize = 36.0,
  });

  final int value;
  final Color color;
  final int? bonusModifier;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0.0, end: value.toDouble()),
      duration: AppDurations.short,
      curve: Curves.easeOutCubic,
      builder: (BuildContext context, double current, _) {
        final int displayInt = current.round();

        return Row(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: <Widget>[
            Text(
              '$displayInt',
              style: AppType.displayL.copyWith(
                fontSize: fontSize,
                color: color,
                fontFeatures: const <FontFeature>[
                  FontFeature.tabularFigures(),
                ],
              ),
            ),
            if (bonusModifier != null && bonusModifier! > 0) ...<Widget>[
              const SizedBox(width: Space.xs),
              Text(
                '+$bonusModifier',
                style: AppType.label.copyWith(
                  fontSize: fontSize * 0.45,
                  color: Palette.accent,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}
