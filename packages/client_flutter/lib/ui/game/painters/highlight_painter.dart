import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Helper mapping win probability (0.0–1.0) to tactical odds color (Ticket 04.5).
Color oddsColor(double p) => p < 0.5
    ? Color.lerp(Palette.defeat, Palette.warning, (p - 0.35).clamp(0, 0.15) / 0.15)!
    : Color.lerp(Palette.warning, Palette.victory, ((p - 0.5) / 0.25).clamp(0, 1))!;

/// Renders L8: Dynamic highlights (selection sweep, valid target breathing glow,
/// hover pre-lift, win-odds shared border projection, and focus-mode desaturation).
class HighlightPainter extends CustomPainter {
  HighlightPainter({
    required this.pathBuilder,
    required this.viewport,
    required this.state,
    this.selectedTerritoryId,
    this.highlightedTargetIds = const <int>{},
    this.hoveredTerritoryId,
    this.pulsePhase = 0.0,
    this.hoveredWinOdds,
    super.repaint,
  });

  final TerritoryPathBuilder pathBuilder;
  final MapViewport viewport;
  final GameState state;
  final int? selectedTerritoryId;
  final Set<int> highlightedTargetIds;
  final int? hoveredTerritoryId;
  final double pulsePhase; // 0.0..1.0
  final double? hoveredWinOdds;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width <= 0 || size.height <= 0 || state.territories.isEmpty) {
      return;
    }

    canvas.save();
    canvas.translate(viewport.translation.dx, viewport.translation.dy);
    canvas.scale(viewport.scale, viewport.scale);

    final bool hasSelection = selectedTerritoryId != null;

    // 1. Focus-mode desaturation: Dim non-interactive tiles while a territory is selected
    if (hasSelection) {
      final Paint dimPaint = Paint()
        ..color = Palette.board.withValues(alpha: 0.38);

      for (final Territory t in state.territories) {
        if (t.id != selectedTerritoryId &&
            !highlightedTargetIds.contains(t.id)) {
          final Path path = pathBuilder.pathOf(t.id);
          canvas.drawPath(path, dimPaint);
        }
      }
    }

    // 2. Valid target breathing edge glow
    if (highlightedTargetIds.isNotEmpty) {
      final double pulse = 0.5 + 0.5 * pulsePhase;
      final Color targetGlowColor = Color.lerp(
        Palette.defeat,
        Palette.warning,
        pulse,
      )!;

      final Paint targetStrokePaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.5 / viewport.scale.clamp(0.5, 2.0)
        ..color = targetGlowColor.withValues(alpha: 0.85);

      for (final int targetId in highlightedTargetIds) {
        final Path perim = pathBuilder.perimeterOf(targetId);
        canvas.drawPath(perim, targetStrokePaint);
      }
    }

    // 3. Hovered territory glow (when not selected and not a valid target)
    if (hoveredTerritoryId != null &&
        hoveredTerritoryId != selectedTerritoryId &&
        !highlightedTargetIds.contains(hoveredTerritoryId)) {
      final Territory? hovered = state.territories
          .where((Territory t) => t.id == hoveredTerritoryId)
          .firstOrNull;

      if (hovered != null &&
          hovered.ownerIndex == state.currentPlayerIndex &&
          hovered.diceCount > 1) {
        final PlayerRamp ramp = PlayerPalette.forPlayer(hovered.ownerIndex);
        final Paint hoverPaint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3.0 / viewport.scale.clamp(0.5, 2.0)
          ..color = ramp.light.withValues(alpha: 0.75);

        final Path perim = pathBuilder.perimeterOf(hoveredTerritoryId!);
        canvas.drawPath(perim, hoverPaint);
      }
    }

    // 4. Selected territory outer glow & double stroke
    if (selectedTerritoryId != null) {
      final Path perim = pathBuilder.perimeterOf(selectedTerritoryId!);

      // Outer glow
      final Paint glowPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 6.0 / viewport.scale.clamp(0.5, 2.0)
        ..color = Palette.accent.withValues(alpha: 0.45)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4.0);
      canvas.drawPath(perim, glowPaint);

      // Core crisp stroke
      final Paint corePaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.8 / viewport.scale.clamp(0.5, 2.0)
        ..color = Palette.accent;
      canvas.drawPath(perim, corePaint);
    }

    // 5. Tactical win-odds projection onto shared border
    if (selectedTerritoryId != null &&
        hoveredTerritoryId != null &&
        highlightedTargetIds.contains(hoveredTerritoryId) &&
        hoveredWinOdds != null) {
      final Path border = pathBuilder.sharedBorder(
        selectedTerritoryId!,
        hoveredTerritoryId!,
      );

      if (border.computeMetrics().isNotEmpty) {
        final Color seamColor = oddsColor(hoveredWinOdds!);
        final Paint oddsPaint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 5.0 / viewport.scale.clamp(0.5, 2.0)
          ..color = seamColor;

        canvas.drawPath(border, oddsPaint);
      }
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant HighlightPainter oldDelegate) {
    return oldDelegate.selectedTerritoryId != selectedTerritoryId ||
        oldDelegate.highlightedTargetIds != highlightedTargetIds ||
        oldDelegate.hoveredTerritoryId != hoveredTerritoryId ||
        oldDelegate.pulsePhase != pulsePhase ||
        oldDelegate.hoveredWinOdds != hoveredWinOdds ||
        oldDelegate.viewport != viewport;
  }
}
