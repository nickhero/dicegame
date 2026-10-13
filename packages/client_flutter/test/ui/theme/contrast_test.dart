import 'dart:math' as math;
import 'dart:ui';

import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter_test/flutter_test.dart';

/// Computes the relative luminance of a color according to WCAG 2.1 specifications.
double _relativeLuminance(Color color) {
  double channel(double value) {
    if (value <= 0.03928) {
      return value / 12.92;
    }
    return math.pow((value + 0.055) / 1.055, 2.4).toDouble();
  }

  final double r = channel(color.r);
  final double g = channel(color.g);
  final double b = channel(color.b);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/// Computes the WCAG contrast ratio between two colors.
double _contrastRatio(Color c1, Color c2) {
  final double l1 = _relativeLuminance(c1);
  final double l2 = _relativeLuminance(c2);
  final double lighter = math.max(l1, l2);
  final double darker = math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

void main() {
  group('Ticket 05.1: WCAG Contrast & Palette Audit', () {
    test('Text tokens on slate board meet WCAG contrast thresholds', () {
      // textPrimary vs board >= 7:1 (AAA)
      final double primaryRatio = _contrastRatio(Palette.textPrimary, Palette.board);
      expect(primaryRatio, greaterThanOrEqualTo(7.0));

      // textSecondary vs board >= 7:1
      final double secondaryRatio =
          _contrastRatio(Palette.textSecondary, Palette.board);
      expect(secondaryRatio, greaterThanOrEqualTo(7.0));

      // textTertiary vs board >= 4.5:1 (AA)
      final double tertiaryRatio =
          _contrastRatio(Palette.textTertiary, Palette.board);
      expect(tertiaryRatio, greaterThanOrEqualTo(4.5));
    });

    test('Universal ink on every player base meets AAA (>= 7:1)', () {
      for (final PlayerRamp ramp in PlayerPalette.ramps) {
        final double ratio = _contrastRatio(ramp.ink, ramp.base);
        expect(
          ratio,
          greaterThanOrEqualTo(7.0),
          reason: 'Player ${ramp.id} (${ramp.name}) ink contrast was $ratio',
        );
      }
    });

    test('Every player base on board meets contrast >= 3:1', () {
      for (final PlayerRamp ramp in PlayerPalette.ramps) {
        final double ratio = _contrastRatio(ramp.base, Palette.board);
        expect(
          ratio,
          greaterThanOrEqualTo(3.0),
          reason: 'Player ${ramp.id} (${ramp.name}) board contrast was $ratio',
        );
      }
    });
  });
}
