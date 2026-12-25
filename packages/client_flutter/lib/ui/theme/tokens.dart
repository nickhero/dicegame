import 'package:flutter/widgets.dart';

/// Spacing tokens based on the 4pt grid (DS §4).
abstract final class Space {
  static const double xxs = 2.0;
  static const double xs = 4.0;
  static const double s = 8.0;
  static const double m = 12.0;
  static const double l = 16.0;
  static const double xl = 24.0;
  static const double xxl = 32.0;
  static const double xxxl = 48.0;
}

/// Border radius tokens for physical tactile panels and chips (DS §4).
abstract final class Radii {
  static const double chip = 999.0;
  static const double s = 8.0;
  static const double m = 14.0;
  static const double l = 20.0;
  static const double xl = 28.0;

  static const BorderRadius radiusS = BorderRadius.all(Radius.circular(s));
  static const BorderRadius radiusM = BorderRadius.all(Radius.circular(m));
  static const BorderRadius radiusL = BorderRadius.all(Radius.circular(l));
  static const BorderRadius radiusXl = BorderRadius.all(Radius.circular(xl));
  static const BorderRadius radiusChip = BorderRadius.all(Radius.circular(chip));
}

/// Elevation tokens representing physical object height above the table (DS §4).
abstract final class Elevation {
  /// e0: Table surface (height 0).
  static const List<BoxShadow> e0 = <BoxShadow>[];

  /// e1: Idle territory tile (height 2).
  static const List<BoxShadow> e1 = <BoxShadow>[
    BoxShadow(
      offset: Offset(1, 2),
      blurRadius: 3,
      color: Color(0x66000000), // #000@40%
    ),
  ];

  /// e2: Hovered tile, buttons, tactile cards (height 6).
  static const List<BoxShadow> e2 = <BoxShadow>[
    BoxShadow(
      offset: Offset(2, 5),
      blurRadius: 10,
      color: Color(0x73000000), // #000@45%
    ),
  ];

  /// e3: Selected tile, HUD glass panels (height 12).
  static const List<BoxShadow> e3 = <BoxShadow>[
    BoxShadow(
      offset: Offset(3, 10),
      blurRadius: 22,
      color: Color(0x80000000), // #000@50%
    ),
  ];

  /// e4: Modals, Battle Stage (height 24).
  static const List<BoxShadow> e4 = <BoxShadow>[
    BoxShadow(
      offset: Offset(4, 18),
      blurRadius: 40,
      color: Color(0x8C000000), // #000@55%
    ),
  ];

  /// Interpolates between two [List<BoxShadow>] elevation levels.
  static List<BoxShadow> lerp(
    List<BoxShadow> a,
    List<BoxShadow> b,
    double t,
  ) {
    if (a.isEmpty && b.isEmpty) return <BoxShadow>[];
    if (a.isEmpty) {
      return b.map((BoxShadow s) => BoxShadow.lerp(null, s, t)!).toList();
    }
    if (b.isEmpty) {
      return a.map((BoxShadow s) => BoxShadow.lerp(s, null, t)!).toList();
    }
    final int count = a.length > b.length ? a.length : b.length;
    final List<BoxShadow> result = <BoxShadow>[];
    for (int i = 0; i < count; i++) {
      final BoxShadow? shadowA = i < a.length ? a[i] : null;
      final BoxShadow? shadowB = i < b.length ? b[i] : null;
      final BoxShadow? interpolated = BoxShadow.lerp(shadowA, shadowB, t);
      if (interpolated != null) result.add(interpolated);
    }
    return result;
  }
}

/// Motion duration tokens (DS §7.1).
abstract final class AppDurations {
  static const Duration micro = Duration(milliseconds: 90);
  static const Duration short = Duration(milliseconds: 160);
  static const Duration medium = Duration(milliseconds: 260);
  static const Duration long = Duration(milliseconds: 420);
  static const Duration dramatic = Duration(milliseconds: 700);
}

/// Standard animation curves (DS §7.2).
abstract final class AppCurves {
  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;
  static const Curve pop = Curves.easeOutBack;
  static const Curve settle = Cubic(0.16, 1.0, 0.3, 1.0);
  static const Curve elastic = ElasticOutCurve(0.55);
}

/// Physics spring simulations for tactile buttons and sliding segmented controls (DS §7).
abstract final class Springs {
  /// Snappy spring for button press release and slider thumbs.
  static const SpringDescription snappy = SpringDescription(
    mass: 1.0,
    stiffness: 340.0,
    damping: 26.0,
  );

  /// Slower, gentle spring for panel slides.
  static const SpringDescription gentle = SpringDescription(
    mass: 1.0,
    stiffness: 220.0,
    damping: 24.0,
  );
}
