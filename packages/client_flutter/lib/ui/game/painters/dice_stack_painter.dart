import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/dice_sprite_atlas.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Renders ceramic dice stacks, count badges, and tactical power-up badges (Ticket 04.4).
class DiceStackPainter extends CustomPainter {
  DiceStackPainter({
    required this.state,
    required this.pathBuilder,
    required this.viewport,
    required this.atlas,
    this.animationTime = 0.0,
    this.humanPlayerIndex,
    this.showDiceCounts = true,
    this.lite = false,
  });

  final GameState state;
  final TerritoryPathBuilder pathBuilder;
  final MapViewport viewport;
  final DiceSpriteAtlas atlas;
  final double animationTime;
  final int? humanPlayerIndex;
  final bool showDiceCounts;
  final bool lite;

  /// Returns the anchor [Offset] in screen coordinates for a given territory's stack top.
  Offset stackAnchorFor(int territoryId) {
    final Offset centroid =
        viewport.worldToScreen(pathBuilder.centroidOf(territoryId));
    final Territory? territory = state.territories
        .where((Territory t) => t.id == territoryId)
        .firstOrNull;
    final int count = territory?.diceCount ?? 1;
    final double edge = _computeEdgeLength();

    if (count <= 4) {
      final int level = count - 1;
      return Offset(centroid.dx, centroid.dy - 0.62 * edge * level);
    } else {
      final int frontLevel = count - 5;
      return Offset(
        centroid.dx + 0.225 * edge,
        centroid.dy + 0.30 * edge - 0.62 * edge * frontLevel,
      );
    }
  }

  double _computeEdgeLength() {
    return (14.0 * viewport.scale).clamp(9.0, 36.0);
  }

  @override
  void paint(Canvas canvas, Size size) {
    if (state.territories.isEmpty) return;

    final double edge = _computeEdgeLength();
    final double scale = edge / (atlas.cellWidth * 0.42);

    // 1. Draw contact shadows under stacks
    _paintContactShadows(canvas, edge);

    // 2. Batch-draw all dice cubes with a single drawAtlas call
    _paintDiceAtlas(canvas, edge, scale);

    // 3. Draw count badges & power-up tokens
    _paintBadgesAndTokens(canvas, edge);
  }

  void _paintContactShadows(Canvas canvas, double edge) {
    final Paint shadowPaint = Paint()..color = const Color(0x73000000); // 45% black
    if (!lite) {
      shadowPaint.maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.0);
    }

    for (final Territory t in state.territories) {
      final Offset c = viewport.worldToScreen(pathBuilder.centroidOf(t.id));
      final bool doubled = t.diceCount > 4;
      final Rect shadowRect = Rect.fromCenter(
        center: Offset(c.dx, c.dy + edge * 0.38),
        width: edge * (doubled ? 2.1 : 1.5),
        height: edge * 0.72,
      );
      canvas.drawOval(shadowRect, shadowPaint);
    }
  }

  void _paintDiceAtlas(Canvas canvas, double edge, double scale) {
    final List<ui.RSTransform> transforms = <ui.RSTransform>[];
    final List<Rect> rects = <Rect>[];

    final double anchorX = atlas.cellWidth / 2;
    final double anchorY = atlas.cellHeight / 2;

    for (final Territory t in state.territories) {
      final Offset c = viewport.worldToScreen(pathBuilder.centroidOf(t.id));
      final int count = t.diceCount.clamp(1, 8);
      final int player = t.ownerIndex;

      if (count <= 4) {
        // Back column only (levels 0..count-1)
        for (int i = 0; i < count; i++) {
          final Offset pos = Offset(c.dx, c.dy - 0.62 * edge * i);
          final int face = (i == count - 1) ? 0 : (((t.id * 7 + i * 3) % 6) + 1);
          transforms.add(
            ui.RSTransform.fromComponents(
              rotation: 0.0,
              scale: scale,
              anchorX: anchorX,
              anchorY: anchorY,
              translateX: pos.dx,
              translateY: pos.dy,
            ),
          );
          rects.add(atlas.rectFor(player, face));
        }
      } else {
        // Two columns: Back (dice 0..3) then Front (dice 4..count-1)
        // 1. Back column (0..3)
        for (int i = 0; i < 4; i++) {
          final Offset pos = Offset(
            c.dx - 0.225 * edge,
            c.dy - 0.62 * edge * i,
          );
          final int face = ((t.id * 7 + i * 3) % 6) + 1;
          transforms.add(
            ui.RSTransform.fromComponents(
              rotation: 0.0,
              scale: scale,
              anchorX: anchorX,
              anchorY: anchorY,
              translateX: pos.dx,
              translateY: pos.dy,
            ),
          );
          rects.add(atlas.rectFor(player, face));
        }

        // 2. Front column (4..count-1)
        final int frontCount = count - 4;
        for (int j = 0; j < frontCount; j++) {
          final int dieIndex = 4 + j;
          final Offset pos = Offset(
            c.dx + 0.225 * edge,
            c.dy + 0.30 * edge - 0.62 * edge * j,
          );
          final int face =
              (dieIndex == count - 1) ? 0 : (((t.id * 7 + dieIndex * 3) % 6) + 1);
          transforms.add(
            ui.RSTransform.fromComponents(
              rotation: 0.0,
              scale: scale,
              anchorX: anchorX,
              anchorY: anchorY,
              translateX: pos.dx,
              translateY: pos.dy,
            ),
          );
          rects.add(atlas.rectFor(player, face));
        }
      }
    }

    if (transforms.isNotEmpty) {
      canvas.drawAtlas(
        atlas.image,
        transforms,
        rects,
        null,
        null,
        null,
        Paint()..filterQuality = FilterQuality.medium,
      );
    }
  }

  void _paintBadgesAndTokens(Canvas canvas, double edge) {
    for (final Territory t in state.territories) {
      final Offset c = viewport.worldToScreen(pathBuilder.centroidOf(t.id));
      final int count = t.diceCount;
      final PlayerRamp ramp = PlayerPalette.forPlayer(t.ownerIndex);

      // 1. Count Badge (bottom-right of stack)
      if (showDiceCounts) {
        final double bx = c.dx + (count > 4 ? 0.68 : 0.48) * edge;
        final double by = c.dy + 0.18 * edge;
        _paintDiceCountBadge(canvas, t, ramp, Offset(bx, by), edge);
      }

      // 2. Tactical Power-Up Token (top-left of stack)
      if (t.powerUp != null) {
        final double topY = c.dy - 0.62 * edge * (count <= 4 ? count - 1 : 3);
        final double bob =
            math.sin((animationTime * 2 * math.pi / 3.0) + t.id * 1.618) * 1.5;
        final Offset tokenPos = Offset(c.dx - 0.68 * edge, topY - 6.0 + bob);
        _paintPowerUpToken(canvas, t, tokenPos);
      }
    }
  }

  void _paintDiceCountBadge(
    Canvas canvas,
    Territory t,
    PlayerRamp ramp,
    Offset pos,
    double edge,
  ) {
    final double radius = (edge * 0.44).clamp(8.5, 16.0);
    final bool isMax = t.diceCount >= 8;

    // Dark glass chip background
    final Paint bgPaint = Paint()..color = const Color(0xD90A0D13);
    canvas.drawCircle(pos, radius, bgPaint);

    // 1.5 dp ring: ramp.base or warning if MAX
    final Color ringColor = isMax ? Palette.warning : ramp.base;
    final Paint ringPaint = Paint()
      ..color = ringColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    canvas.drawCircle(pos, radius, ringPaint);

    // MAX tick indicator
    if (isMax) {
      final Paint maxTickPaint = Paint()
        ..color = Palette.warning
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.0;
      canvas.drawLine(
        Offset(pos.dx - 2.5, pos.dy - radius - 1.5),
        Offset(pos.dx + 2.5, pos.dy - radius - 1.5),
        maxTickPaint,
      );
    }

    // Centered dice count text
    final TextSpan span = TextSpan(
      text: '${t.diceCount}',
      style: TextStyle(
        color: Palette.textPrimary,
        fontSize: (radius * 1.25).clamp(10.0, 16.0),
        fontWeight: FontWeight.w800,
      ),
    );
    final TextPainter tp = TextPainter(
      text: span,
      textAlign: TextAlign.center,
      textDirection: TextDirection.ltr,
    )..layout();

    tp.paint(
      canvas,
      Offset(pos.dx - tp.width / 2, pos.dy - tp.height / 2),
    );
  }

  void _paintPowerUpToken(
    Canvas canvas,
    Territory t,
    Offset center,
  ) {
    final PowerUpType type = t.powerUp!;
    final Color accentColor = _powerUpColor(type);
    const double r = 9.0; // 18 dp hex token

    // Hexagon path
    final Path hexPath = Path();
    for (int i = 0; i < 6; i++) {
      final double angle = -math.pi / 2 + (i * math.pi / 3);
      final double x = center.dx + math.cos(angle) * r;
      final double y = center.dy + math.sin(angle) * r;
      if (i == 0) {
        hexPath.moveTo(x, y);
      } else {
        hexPath.lineTo(x, y);
      }
    }
    hexPath.close();

    // 6% accent glow
    if (!lite) {
      final Paint glowPaint = Paint()
        ..color = accentColor.withValues(alpha: 0.22)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.5);
      canvas.drawPath(hexPath, glowPaint);
    }

    // Glass fill
    final Paint fillPaint = Paint()..color = const Color(0xE6121722);
    canvas.drawPath(hexPath, fillPaint);

    // Accent rim
    final Paint rimPaint = Paint()
      ..color = accentColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;
    canvas.drawPath(hexPath, rimPaint);

    // Ready pulse ring for manual power-ups owned by active human
    final bool isManual =
        type == PowerUpType.fortify || type == PowerUpType.reinforce;
    final bool isOwnedByHuman =
        humanPlayerIndex != null && t.ownerIndex == humanPlayerIndex;

    if (isManual && isOwnedByHuman) {
      final double pulse = (math.sin(animationTime * 4.0).abs());
      final double pulseRadius = r + 2.0 + pulse * 3.0;
      final double pulseAlpha = (1.0 - pulse * 0.7).clamp(0.0, 1.0) * 0.65;
      final Paint pulsePaint = Paint()
        ..color = accentColor.withValues(alpha: pulseAlpha)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.0;
      canvas.drawCircle(center, pulseRadius, pulsePaint);
    }

    // Draw vector glyph
    _paintPowerUpGlyph(canvas, type, center, accentColor);
  }

  Color _powerUpColor(PowerUpType type) {
    switch (type) {
      case PowerUpType.shield:
        return const Color(0xFF7CF5FF);
      case PowerUpType.charge:
        return const Color(0xFFFFC247);
      case PowerUpType.fortify:
        return const Color(0xFFB28BFF);
      case PowerUpType.reinforce:
        return const Color(0xFF34E08A);
    }
  }

  void _paintPowerUpGlyph(
    Canvas canvas,
    PowerUpType type,
    Offset c,
    Color color,
  ) {
    final Paint glyphPaint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.3
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final Path p = Path();
    switch (type) {
      case PowerUpType.shield:
        p
          ..moveTo(c.dx - 3.5, c.dy - 4.5)
          ..lineTo(c.dx + 3.5, c.dy - 4.5)
          ..lineTo(c.dx + 3.5, c.dy - 1.0)
          ..quadraticBezierTo(c.dx + 3.5, c.dy + 4.0, c.dx, c.dy + 5.0)
          ..quadraticBezierTo(c.dx - 3.5, c.dy + 4.0, c.dx - 3.5, c.dy - 1.0)
          ..close();
        canvas.drawPath(p, glyphPaint);
      case PowerUpType.charge:
        final Paint fill = Paint()
          ..color = color
          ..style = PaintingStyle.fill;
        p
          ..moveTo(c.dx + 1.0, c.dy - 5.0)
          ..lineTo(c.dx - 3.5, c.dy + 0.5)
          ..lineTo(c.dx, c.dy + 0.5)
          ..lineTo(c.dx - 1.0, c.dy + 5.0)
          ..lineTo(c.dx + 3.5, c.dy - 0.5)
          ..lineTo(c.dx, c.dy - 0.5)
          ..close();
        canvas.drawPath(p, fill);
      case PowerUpType.fortify:
        // Castle crenelation / tower
        p
          ..moveTo(c.dx - 4.0, c.dy + 4.0)
          ..lineTo(c.dx - 4.0, c.dy - 3.0)
          ..lineTo(c.dx - 2.0, c.dy - 3.0)
          ..lineTo(c.dx - 2.0, c.dy - 1.0)
          ..lineTo(c.dx + 2.0, c.dy - 1.0)
          ..lineTo(c.dx + 2.0, c.dy - 3.0)
          ..lineTo(c.dx + 4.0, c.dy - 3.0)
          ..lineTo(c.dx + 4.0, c.dy + 4.0)
          ..close();
        canvas.drawPath(p, glyphPaint);
      case PowerUpType.reinforce:
        // Plus glyph
        p
          ..moveTo(c.dx - 3.5, c.dy)
          ..lineTo(c.dx + 3.5, c.dy)
          ..moveTo(c.dx, c.dy - 3.5)
          ..lineTo(c.dx, c.dy + 3.5);
        canvas.drawPath(p, glyphPaint);
    }
  }

  @override
  bool shouldRepaint(covariant DiceStackPainter oldDelegate) {
    return oldDelegate.state != state ||
        oldDelegate.viewport != viewport ||
        oldDelegate.animationTime != animationTime ||
        oldDelegate.showDiceCounts != showDiceCounts ||
        oldDelegate.lite != lite ||
        oldDelegate.humanPlayerIndex != humanPlayerIndex;
  }
}
