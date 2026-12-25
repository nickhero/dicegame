import 'dart:ui';

import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:client_flutter/ui/theme/materials.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:flutter/material.dart';

/// Frosted acrylic glass panel component (DS §5, Ticket 05.1).
class GlassPanel extends StatelessWidget {
  const GlassPanel({
    required this.child,
    super.key,
    this.radius = Radii.l,
    this.tint,
    this.padding,
    this.tier,
  });

  final Widget child;
  final double radius;
  final Color? tint;
  final EdgeInsetsGeometry? padding;
  final GraphicsTier? tier;

  @override
  Widget build(BuildContext context) {
    final GameThemeData? gameTheme =
        Theme.of(context).extension<GameThemeData>();
    final GraphicsTier effectiveTier =
        tier ?? gameTheme?.tier ?? GraphicsTier.full;

    final BoxDecoration decoration = Materials.glass(
      radius: radius,
      tint: tint,
      tier: effectiveTier,
    );

    final Widget content = Container(
      padding: padding,
      decoration: decoration,
      child: child,
    );

    if (effectiveTier.isLite) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: content,
      );
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 18.0, sigmaY: 18.0),
        child: content,
      ),
    );
  }
}
