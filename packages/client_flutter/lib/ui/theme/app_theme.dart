import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:flutter/material.dart';

/// Extension carrying Neo-Tabletop configuration in the Flutter theme (DS §9).
class GameThemeData extends ThemeExtension<GameThemeData> {
  const GameThemeData({
    this.tier = GraphicsTier.full,
    this.motionScale = 1.0,
    this.reduceMotion = false,
  });

  final GraphicsTier tier;
  final double motionScale;
  final bool reduceMotion;

  @override
  ThemeExtension<GameThemeData> copyWith({
    GraphicsTier? tier,
    double? motionScale,
    bool? reduceMotion,
  }) {
    return GameThemeData(
      tier: tier ?? this.tier,
      motionScale: motionScale ?? this.motionScale,
      reduceMotion: reduceMotion ?? this.reduceMotion,
    );
  }

  @override
  ThemeExtension<GameThemeData> lerp(
    covariant ThemeExtension<GameThemeData>? other,
    double t,
  ) {
    if (other is! GameThemeData) return this;
    return GameThemeData(
      tier: t < 0.5 ? tier : other.tier,
      motionScale: motionScale + (other.motionScale - motionScale) * t,
      reduceMotion: t < 0.5 ? reduceMotion : other.reduceMotion,
    );
  }
}

/// Builds the authoritative DiceWars Neo-Tabletop [ThemeData].
ThemeData buildAppTheme({
  GraphicsTier tier = GraphicsTier.full,
  double motionScale = 1.0,
  bool reduceMotion = false,
}) {
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: Palette.board,
    canvasColor: Palette.surface,
    splashFactory: NoSplash.splashFactory,
    colorScheme: const ColorScheme.dark(
      surface: Palette.surface,
      primary: Palette.accent,
      secondary: Palette.warning,
      error: Palette.defeat,
    ),
    textTheme: AppType.buildTextTheme(),
    extensions: <ThemeExtension<dynamic>>[
      GameThemeData(
        tier: tier,
        motionScale: motionScale,
        reduceMotion: reduceMotion,
      ),
    ],
  );
}
