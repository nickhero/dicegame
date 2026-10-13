import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Paints a single glossy ceramic die in 30° isometric view (Ticket 04.4, DS §2.3/2.4).
///
/// [face]: `0` = player sigil; `1..6` = cosmetic pips.
/// [cellRect]: bounds within the atlas for this die.
void paintCeramicDie(
  Canvas canvas,
  PlayerRamp ramp,
  int face,
  Rect cellRect, {
  bool lite = false,
}) {
  final double cx = cellRect.center.dx;
  final double cy = cellRect.center.dy;

  // Geometry: 30° isometric cube
  final double edge = cellRect.width * 0.42;
  const double cos30 = 0.86602540378; // sqrt(3)/2
  const double sin30 = 0.5;

  final double dx = edge * cos30;
  final double dy = edge * sin30;
  final double h = edge * 0.68;

  // Center top face slightly above vertical midpoint
  final double topFaceCenterY = cy - h * 0.36;
  final Offset top = Offset(cx, topFaceCenterY - dy);
  final Offset right = Offset(cx + dx, topFaceCenterY);
  final Offset bottom = Offset(cx, topFaceCenterY + dy);
  final Offset left = Offset(cx - dx, topFaceCenterY);

  final Offset bottomLeft = Offset(cx - dx, topFaceCenterY + h);
  final Offset bottomCenter = Offset(cx, topFaceCenterY + dy + h);
  final Offset bottomRight = Offset(cx + dx, topFaceCenterY + h);

  // 1. Left face (base darkened 18%)
  final HSLColor baseHsl = HSLColor.fromColor(ramp.base);
  final Color leftFaceColor = baseHsl
      .withLightness((baseHsl.lightness - 0.18).clamp(0.0, 1.0))
      .toColor();
  final Path leftPath = Path()
    ..moveTo(left.dx, left.dy)
    ..lineTo(bottom.dx, bottom.dy)
    ..lineTo(bottomCenter.dx, bottomCenter.dy)
    ..lineTo(bottomLeft.dx, bottomLeft.dy)
    ..close();
  canvas.drawPath(leftPath, Paint()..color = leftFaceColor);

  // 2. Right face (deep ramp)
  final Path rightPath = Path()
    ..moveTo(right.dx, right.dy)
    ..lineTo(bottom.dx, bottom.dy)
    ..lineTo(bottomCenter.dx, bottomCenter.dy)
    ..lineTo(bottomRight.dx, bottomRight.dy)
    ..close();
  canvas.drawPath(rightPath, Paint()..color = ramp.deep);

  // 3. Highlight seam between faces (0.6 dp light@40%)
  final Paint seamPaint = Paint()
    ..color = ramp.light.withValues(alpha: 0.40)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 0.6;
  canvas.drawLine(bottom, bottomCenter, seamPaint);

  // 4. Top face (linear gradient light -> base TL to BR)
  final Path topPath = Path()
    ..moveTo(top.dx, top.dy)
    ..lineTo(right.dx, right.dy)
    ..lineTo(bottom.dx, bottom.dy)
    ..lineTo(left.dx, left.dy)
    ..close();

  final Paint topPaint = Paint()
    ..shader = ui.Gradient.linear(
      top,
      bottom,
      <Color>[ramp.light, ramp.base],
    );
  canvas.drawPath(topPath, topPaint);

  // Top face edge rim
  final Paint rimPaint = Paint()
    ..color = ramp.light.withValues(alpha: 0.35)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 0.5;
  canvas.drawPath(topPath, rimPaint);

  // 5. Specular highlight (soft ellipse TL, #FFFFFF@35%, blur 1.5)
  if (!lite) {
    final Offset specularCenter =
        Offset(cx - dx * 0.35, topFaceCenterY - dy * 0.35);
    final Rect specRect = Rect.fromCenter(
      center: specularCenter,
      width: dx * 0.45,
      height: dy * 0.40,
    );
    final Paint specPaint = Paint()
      ..color = const Color(0x59FFFFFF)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.5);
    canvas.drawOval(specRect, specPaint);
  }

  // 6. Engraved pips or player sigil
  final Offset topCenter = Offset(cx, topFaceCenterY);

  if (face >= 1 && face <= 6) {
    _paintPips(canvas, ramp, face, topCenter, dx, dy, edge);
  } else {
    _paintSigil(canvas, ramp, topCenter, edge);
  }
}

/// Helper to project (u, v) in [-1, 1] onto the 30° isometric top face.
Offset _projectTopFace(Offset center, double u, double v, double dx, double dy) {
  // u moves along axis towards bottom-left / top-right
  // v moves along axis towards top-left / bottom-right
  return Offset(
    center.dx + (u - v) * (dx * 0.38),
    center.dy + (u + v) * (dy * 0.38),
  );
}

void _paintPips(
  Canvas canvas,
  PlayerRamp ramp,
  int face,
  Offset center,
  double dx,
  double dy,
  double edge,
) {
  final List<Offset> unitPoints = <Offset>[];
  switch (face) {
    case 1:
      unitPoints.add(Offset.zero);
    case 2:
      unitPoints.addAll(const <Offset>[Offset(-0.6, -0.6), Offset(0.6, 0.6)]);
    case 3:
      unitPoints.addAll(const <Offset>[
        Offset(-0.6, -0.6),
        Offset.zero,
        Offset(0.6, 0.6),
      ]);
    case 4:
      unitPoints.addAll(const <Offset>[
        Offset(-0.6, -0.6),
        Offset(0.6, -0.6),
        Offset(-0.6, 0.6),
        Offset(0.6, 0.6),
      ]);
    case 5:
      unitPoints.addAll(const <Offset>[
        Offset(-0.6, -0.6),
        Offset(0.6, -0.6),
        Offset.zero,
        Offset(-0.6, 0.6),
        Offset(0.6, 0.6),
      ]);
    case 6:
      unitPoints.addAll(const <Offset>[
        Offset(-0.6, -0.6),
        Offset(0.6, -0.6),
        Offset(-0.6, 0.0),
        Offset(0.6, 0.0),
        Offset(-0.6, 0.6),
        Offset(0.6, 0.6),
      ]);
  }

  final double pipRadius = edge * 0.082;
  final Paint highlightPaint = Paint()
    ..color = ramp.light.withValues(alpha: 0.50);
  final Paint pipPaint = Paint()..color = ramp.ink.withValues(alpha: 0.85);

  for (final Offset pt in unitPoints) {
    final Offset p = _projectTopFace(center, pt.dx, pt.dy, dx, dy);
    // 0.5 dp bottom-right highlight for engraved appearance
    canvas.drawCircle(p + const Offset(0.3, 0.4), pipRadius, highlightPaint);
    canvas.drawCircle(p, pipRadius, pipPaint);
  }
}

void _paintSigil(
  Canvas canvas,
  PlayerRamp ramp,
  Offset center,
  double edge,
) {
  final double r = edge * 0.28;
  final Path sigilPath = Path();

  switch (ramp.id) {
    case 0: // Diamond ◆
      sigilPath
        ..moveTo(center.dx, center.dy - r)
        ..lineTo(center.dx + r * 0.85, center.dy)
        ..lineTo(center.dx, center.dy + r)
        ..lineTo(center.dx - r * 0.85, center.dy)
        ..close();
    case 1: // Triangle ▲
      sigilPath
        ..moveTo(center.dx, center.dy - r)
        ..lineTo(center.dx + r * 0.85, center.dy + r * 0.65)
        ..lineTo(center.dx - r * 0.85, center.dy + r * 0.65)
        ..close();
    case 2: // Circle ●
      sigilPath.addOval(Rect.fromCircle(center: center, radius: r * 0.75));
    case 3: // Square ■
      sigilPath.addRect(
        Rect.fromCenter(center: center, width: r * 1.3, height: r * 1.3),
      );
    case 4: // Star ✦
      const int points = 4;
      for (int i = 0; i < points * 2; i++) {
        final double radius = i.isEven ? r : r * 0.42;
        final double angle = -math.pi / 2 + (i * math.pi / points);
        final double x = center.dx + math.cos(angle) * radius;
        final double y = center.dy + math.sin(angle) * radius;
        if (i == 0) {
          sigilPath.moveTo(x, y);
        } else {
          sigilPath.lineTo(x, y);
        }
      }
      sigilPath.close();
    case 5: // Hexagon ⬢
      for (int i = 0; i < 6; i++) {
        final double angle = -math.pi / 2 + (i * math.pi / 3);
        final double x = center.dx + math.cos(angle) * r * 0.82;
        final double y = center.dy + math.sin(angle) * r * 0.82;
        if (i == 0) {
          sigilPath.moveTo(x, y);
        } else {
          sigilPath.lineTo(x, y);
        }
      }
      sigilPath.close();
    case 6: // Cross ✚
      final double w = r * 0.40;
      final double l = r * 0.90;
      sigilPath
        ..moveTo(center.dx - w / 2, center.dy - l)
        ..lineTo(center.dx + w / 2, center.dy - l)
        ..lineTo(center.dx + w / 2, center.dy - w / 2)
        ..lineTo(center.dx + l, center.dy - w / 2)
        ..lineTo(center.dx + l, center.dy + w / 2)
        ..lineTo(center.dx + w / 2, center.dy + w / 2)
        ..lineTo(center.dx + w / 2, center.dy + l)
        ..lineTo(center.dx - w / 2, center.dy + l)
        ..lineTo(center.dx - w / 2, center.dy + w / 2)
        ..lineTo(center.dx - l, center.dy + w / 2)
        ..lineTo(center.dx - l, center.dy - w / 2)
        ..lineTo(center.dx - w / 2, center.dy - w / 2)
        ..close();
    case 7: // Half-moon ◐
      sigilPath.addArc(
        Rect.fromCircle(center: center, radius: r * 0.75),
        -math.pi / 2,
        math.pi,
      );
      sigilPath.close();
    default: // Neutral Ring ○
      sigilPath.addOval(Rect.fromCircle(center: center, radius: r * 0.75));
  }

  // Bevel highlight
  canvas.drawPath(
    sigilPath.shift(const Offset(0.3, 0.4)),
    Paint()..color = ramp.light.withValues(alpha: 0.50),
  );
  // Engraved body
  canvas.drawPath(
    sigilPath,
    Paint()..color = ramp.ink.withValues(alpha: 0.88),
  );
}

/// Pre-baked GPU sprite atlas of all ceramic dice variants (Ticket 04.4).
class DiceSpriteAtlas {
  DiceSpriteAtlas._({
    required this.image,
    required this.rects,
    required this.cellWidth,
    required this.cellHeight,
  });

  /// GPU-resident atlas image containing all 63 dice variants.
  final ui.Image image;

  /// Map from `(playerIndex, face)` to bounding `Rect` inside [image].
  final Map<(int player, int face), Rect> rects;

  final double cellWidth;
  final double cellHeight;

  /// Returns the bounding [Rect] inside the atlas for [playerIndex] and [face].
  Rect rectFor(int playerIndex, int face) {
    final int safePlayer = (playerIndex >= 0 && playerIndex < 8) ? playerIndex : -1;
    final int safeFace = face.clamp(0, 6);
    return rects[(safePlayer, safeFace)] ??
        rects.values.first;
  }

  /// Synchronously bakes the dice atlas onto a GPU [ui.Image].
  static DiceSpriteAtlas bakeSync(double dpr, {bool lite = false}) {
    final double safeDpr = dpr <= 0 ? 1.0 : dpr;
    final int cellW = (40 * safeDpr).round();
    final int cellH = (44 * safeDpr).round();
    final int width = cellW * 7;
    final int height = cellH * 9;

    final ui.PictureRecorder recorder = ui.PictureRecorder();
    final Canvas canvas = Canvas(recorder);
    final Map<(int, int), Rect> rects = <(int, int), Rect>{};

    for (int p = 0; p < 9; p++) {
      final int playerIndex = p < 8 ? p : -1;
      final PlayerRamp ramp = PlayerPalette.forPlayer(playerIndex);
      for (int face = 0; face <= 6; face++) {
        final Rect rect = Rect.fromLTWH(
          (face * cellW).toDouble(),
          (p * cellH).toDouble(),
          cellW.toDouble(),
          cellH.toDouble(),
        );
        rects[(playerIndex, face)] = rect;
        paintCeramicDie(canvas, ramp, face, rect, lite: lite);
      }
    }

    final ui.Picture picture = recorder.endRecording();
    final ui.Image img = picture.toImageSync(width, height);

    return DiceSpriteAtlas._(
      image: img,
      rects: rects,
      cellWidth: cellW.toDouble(),
      cellHeight: cellH.toDouble(),
    );
  }

  /// Asynchronously bakes the dice atlas (Ticket 04.4 spec).
  static Future<DiceSpriteAtlas> bake(double dpr, {bool lite = false}) async {
    return bakeSync(dpr, lite: lite);
  }
}
