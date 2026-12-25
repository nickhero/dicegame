import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/material.dart';

/// Bundled typography tokens matching the Neo-Tabletop specification (DS §3).
abstract final class AppType {
  static const String fontDisplay = 'Unbounded';
  static const String fontUi = 'Inter';
  static const String fontMono = 'JetBrains Mono';

  /// Hero titles (Menu Title, Game Over "VICTORY").
  static const TextStyle displayHero = TextStyle(
    fontFamily: fontDisplay,
    fontSize: 56.0,
    height: 60.0 / 56.0,
    fontWeight: FontWeight.w800,
    letterSpacing: -0.84, // -1.5%
    color: Palette.textPrimary,
  );

  /// Large battle totals and dramatic banners.
  static const TextStyle displayL = TextStyle(
    fontFamily: fontDisplay,
    fontSize: 36.0,
    height: 40.0 / 36.0,
    fontWeight: FontWeight.w800,
    letterSpacing: -0.36, // -1%
    color: Palette.textPrimary,
  );

  /// Medium section headers and dialog titles.
  static const TextStyle displayM = TextStyle(
    fontFamily: fontDisplay,
    fontSize: 24.0,
    height: 28.0 / 24.0,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.0,
    color: Palette.textPrimary,
  );

  /// In-game map dice count badge numerals.
  static const TextStyle diceCount = TextStyle(
    fontFamily: fontDisplay,
    fontSize: 13.0,
    height: 1.0,
    fontWeight: FontWeight.w800,
    letterSpacing: 0.0,
    color: Palette.textPrimary,
  );

  /// Card titles, panel headers.
  static const TextStyle titleM = TextStyle(
    fontFamily: fontUi,
    fontSize: 18.0,
    height: 24.0 / 18.0,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.0,
    color: Palette.textPrimary,
  );

  /// Body text, rules descriptions.
  static const TextStyle body = TextStyle(
    fontFamily: fontUi,
    fontSize: 15.0,
    height: 22.0 / 15.0,
    fontWeight: FontWeight.w500,
    letterSpacing: 0.0,
    color: Palette.textSecondary,
  );

  /// Buttons, pills, action labels.
  static const TextStyle label = TextStyle(
    fontFamily: fontUi,
    fontSize: 13.0,
    height: 16.0 / 13.0,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.52, // +4% UPPER
    color: Palette.textPrimary,
  );

  /// Tabular numbers for HUD counters and statistics.
  static const TextStyle stat = TextStyle(
    fontFamily: fontUi,
    fontSize: 14.0,
    height: 16.0 / 14.0,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.0,
    fontFeatures: <FontFeature>[
      FontFeature.tabularFigures(),
    ],
    color: Palette.textPrimary,
  );

  /// Log entries, hints, timestamp captions.
  static const TextStyle caption = TextStyle(
    fontFamily: fontUi,
    fontSize: 12.0,
    height: 16.0 / 12.0,
    fontWeight: FontWeight.w500,
    letterSpacing: 0.24, // +2%
    color: Palette.textTertiary,
  );

  /// Monospace text for seeds, dice roll telemetry.
  static const TextStyle mono = TextStyle(
    fontFamily: fontMono,
    fontSize: 13.0,
    height: 16.0 / 13.0,
    fontWeight: FontWeight.w500,
    fontFeatures: <FontFeature>[
      FontFeature.tabularFigures(),
    ],
    color: Palette.textSecondary,
  );

  /// Builds a Flutter [TextTheme] mapped to [AppType] tokens.
  static TextTheme buildTextTheme() {
    return const TextTheme(
      displayLarge: displayHero,
      displayMedium: displayL,
      displaySmall: displayM,
      headlineMedium: titleM,
      titleMedium: titleM,
      bodyLarge: body,
      bodyMedium: body,
      labelLarge: label,
      labelMedium: label,
      bodySmall: caption,
    );
  }
}
