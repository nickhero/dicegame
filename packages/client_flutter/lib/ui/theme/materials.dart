import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:flutter/widgets.dart';

/// A custom [BoxBorder] that renders a stroked gradient boundary (DS §5.1).
class GradientBoxBorder extends BoxBorder {
  const GradientBoxBorder({
    this.gradient = const LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: <Color>[
        Color(0x1AFFFFFF), // white@10% TL
        Color(0x59000000), // black@35% BR
      ],
    ),
    this.width = 1.0,
  });

  final Gradient gradient;
  final double width;

  @override
  BorderSide get top => BorderSide(width: width);

  @override
  BorderSide get bottom => BorderSide(width: width);

  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.all(width);

  @override
  bool get isUniform => true;

  @override
  void paint(
    Canvas canvas,
    Rect rect, {
    TextDirection? textDirection,
    BoxShape shape = BoxShape.rectangle,
    BorderRadius? borderRadius,
  }) {
    if (rect.isEmpty || width <= 0) return;

    final Paint paint = Paint()
      ..shader = gradient.createShader(rect)
      ..style = PaintingStyle.stroke
      ..strokeWidth = width;

    if (shape == BoxShape.circle) {
      final double radius = (rect.shortestSide - width) / 2;
      canvas.drawCircle(rect.center, radius, paint);
    } else {
      if (borderRadius != null && borderRadius != BorderRadius.zero) {
        final RRect rrect = borderRadius.toRRect(rect).deflate(width / 2);
        canvas.drawRRect(rrect, paint);
      } else {
        canvas.drawRect(rect.deflate(width / 2), paint);
      }
    }
  }

  @override
  ShapeBorder scale(double t) {
    return GradientBoxBorder(
      gradient: gradient,
      width: width * t,
    );
  }
}

/// Tactile material decorators (DS §5).
abstract final class Materials {
  /// Frosted acrylic glass panel recipe.
  ///
  /// Wrap with `BackdropFilter(filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18))`
  /// on [GraphicsTier.full].
  static BoxDecoration glass({
    double radius = Radii.l,
    Color? tint,
    GraphicsTier tier = GraphicsTier.full,
  }) {
    final Color base = tint ?? Palette.surface;
    final double alpha1 = tier.isLite ? 0.94 : 0.70;
    final double alpha2 = tier.isLite ? 0.88 : 0.52;

    return BoxDecoration(
      borderRadius: BorderRadius.circular(radius),
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: <Color>[
          base.withValues(alpha: alpha1),
          base.withValues(alpha: alpha2),
        ],
      ),
      border: const GradientBoxBorder(),
      boxShadow: Elevation.e3,
    );
  }

  /// Tactile slate button decoration (DS §5).
  static BoxDecoration slateButton({
    bool primary = false,
    Color? playerColor,
    GraphicsTier tier = GraphicsTier.full,
  }) {
    final Color accentColor = playerColor ?? Palette.accent;
    final List<Color> colors = primary
        ? <Color>[
            accentColor,
            Color.lerp(accentColor, Palette.board, 0.35)!,
          ]
        : const <Color>[
            Palette.surfaceHigh,
            Palette.surfaceRaised,
          ];

    return BoxDecoration(
      borderRadius: BorderRadius.circular(Radii.m),
      gradient: LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: colors,
      ),
      border: Border.all(
        color: primary
            ? accentColor.withValues(alpha: 0.35)
            : const Color(0x1FFFFFFF),
        width: 1.0,
      ),
      boxShadow: Elevation.e2,
    );
  }

  /// Tactile slate card container.
  static BoxDecoration card({
    double radius = Radii.l,
    GraphicsTier tier = GraphicsTier.full,
  }) {
    return BoxDecoration(
      borderRadius: BorderRadius.circular(radius),
      color: Palette.surface,
      border: const GradientBoxBorder(),
      boxShadow: Elevation.e2,
    );
  }
}
