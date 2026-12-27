import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:flutter/widgets.dart';

/// Compact stat pill with rolling counter animation for numeric updates (Ticket 05.1).
class StatPill extends StatelessWidget {
  const StatPill({
    required this.value,
    super.key,
    this.label,
    this.glyph,
    this.tint,
  });

  final String value;
  final String? label;
  final Widget? glyph;
  final Color? tint;

  @override
  Widget build(BuildContext context) {
    final Color accent = tint ?? Palette.accent;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
      decoration: BoxDecoration(
        color: const Color(0xD9121722), // 85% glass
        borderRadius: BorderRadius.circular(Radii.chip),
        border: Border.all(
          color: accent.withValues(alpha: 0.35),
          width: 1.0,
        ),
        boxShadow: Elevation.e1,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (glyph != null) ...<Widget>[
            glyph!,
            const SizedBox(width: Space.xs),
          ],
          if (label != null) ...<Widget>[
            Text(
              label!,
              style: AppType.caption.copyWith(color: Palette.textSecondary),
            ),
            const SizedBox(width: Space.xs),
          ],
          AnimatedSwitcher(
            duration: AppDurations.short,
            switchInCurve: AppCurves.pop,
            switchOutCurve: AppCurves.exit,
            transitionBuilder: (Widget child, Animation<double> animation) {
              final Animation<Offset> inOffset = Tween<Offset>(
                begin: const Offset(0.0, -0.6),
                end: Offset.zero,
              ).animate(animation);
              return SlideTransition(
                position: inOffset,
                child: FadeTransition(opacity: animation, child: child),
              );
            },
            child: Text(
              value,
              key: ValueKey<String>(value),
              style: AppType.stat.copyWith(color: Palette.textPrimary),
            ),
          ),
        ],
      ),
    );
  }
}
