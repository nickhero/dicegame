import 'dart:ui' as ui;

import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:flutter/material.dart';

/// Smooth vector territory timeline graph (Ticket 05.6, DS §3, FX #11).
class TerritoryGraph extends StatefulWidget {
  const TerritoryGraph({
    required this.timeline,
    required this.players,
    super.key,
    this.progress = 1.0,
    this.height = 180.0,
  });

  final MatchTimeline timeline;
  final List<Player> players;
  final double progress;
  final double height;

  @override
  State<TerritoryGraph> createState() => _TerritoryGraphState();
}

class _TerritoryGraphState extends State<TerritoryGraph> {
  int? _hoveredRound;

  @override
  Widget build(BuildContext context) {
    final List<List<int>> data = widget.timeline.territoriesPerRound;
    if (data.length < 2) {
      return SizedBox(
        height: widget.height,
        child: Center(
          child: Text(
            'Timeline data unavailable',
            style: AppType.caption.copyWith(color: Palette.textTertiary),
          ),
        ),
      );
    }

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double width = constraints.maxWidth;
        final double height = widget.height;

        return MouseRegion(
          onHover: (PointerEvent event) {
            final double x = event.localPosition.dx;
            final int roundCount = data.length;
            final double step = width / (roundCount - 1);
            final int round = (x / step).round().clamp(0, roundCount - 1);
            setState(() => _hoveredRound = round);
          },
          onExit: (_) => setState(() => _hoveredRound = null),
          child: GestureDetector(
            onHorizontalDragUpdate: (DragUpdateDetails details) {
              final double x = details.localPosition.dx;
              final int roundCount = data.length;
              final double step = width / (roundCount - 1);
              final int round = (x / step).round().clamp(0, roundCount - 1);
              setState(() => _hoveredRound = round);
            },
            child: Stack(
              clipBehavior: Clip.none,
              children: <Widget>[
                CustomPaint(
                  size: Size(width, height),
                  painter: _TerritoryGraphPainter(
                    timelineData: data,
                    players: widget.players,
                    progress: widget.progress,
                    hoveredRound: _hoveredRound,
                  ),
                ),
                // Tooltip when scrubbing
                if (_hoveredRound != null && _hoveredRound! < data.length)
                  Positioned(
                    top: 8.0,
                    left: ((width / (data.length - 1)) * _hoveredRound!)
                        .clamp(60.0, width - 120.0),
                    child: GlassPanel(
                      padding: const EdgeInsets.symmetric(
                        horizontal: Space.s,
                        vertical: Space.xs,
                      ),
                      radius: Radii.s,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            'Round ${_hoveredRound! + 1}',
                            style: AppType.caption.copyWith(
                              fontWeight: FontWeight.w800,
                              color: Palette.textPrimary,
                            ),
                          ),
                          for (int p = 0; p < widget.players.length; p++)
                            if (p < data[_hoveredRound!].length)
                              Text(
                                '${widget.players[p].name}: ${data[_hoveredRound!][p]} lands',
                                style: AppType.caption.copyWith(
                                  fontSize: 10.0,
                                  color: PlayerPalette.forPlayer(
                                    widget.players[p].id,
                                  ).base,
                                ),
                              ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TerritoryGraphPainter extends CustomPainter {
  const _TerritoryGraphPainter({
    required this.timelineData,
    required this.players,
    required this.progress,
    this.hoveredRound,
  });

  final List<List<int>> timelineData;
  final List<Player> players;
  final double progress;
  final int? hoveredRound;

  @override
  void paint(Canvas canvas, Size size) {
    final int roundCount = timelineData.length;
    if (roundCount < 2) return;

    // Find maximum territory count for vertical scaling
    int maxTerritories = 1;
    for (final List<int> round in timelineData) {
      for (final int count in round) {
        if (count > maxTerritories) maxTerritories = count;
      }
    }

    final double xStep = size.width / (roundCount - 1);
    const double paddingY = 16.0;
    final double graphHeight = size.height - paddingY * 2;

    // Draw horizontal grid lines
    final Paint gridPaint = Paint()
      ..color = const Color(0x1AFFFFFF)
      ..strokeWidth = 1.0;
    canvas.drawLine(
      const Offset(0, paddingY),
      Offset(size.width, paddingY),
      gridPaint,
    );
    canvas.drawLine(
      Offset(0, size.height / 2),
      Offset(size.width, size.height / 2),
      gridPaint,
    );
    canvas.drawLine(
      Offset(0, size.height - paddingY),
      Offset(size.width, size.height - paddingY),
      gridPaint,
    );

    // Draw lines for each player
    for (int p = 0; p < players.length; p++) {
      final Player player = players[p];
      final Color playerColor = PlayerPalette.forPlayer(player.id).base;

      final Path fullPath = Path();
      bool started = false;

      for (int r = 0; r < roundCount; r++) {
        if (p >= timelineData[r].length) continue;
        final int val = timelineData[r][p];
        final double x = r * xStep;
        final double y = size.height -
            paddingY -
            (val / maxTerritories) * graphHeight;

        if (!started) {
          fullPath.moveTo(x, y);
          started = true;
        } else {
          fullPath.lineTo(x, y);
        }
      }

      if (progress < 1.0) {
        // Extract partial path based on progress
        final ui.PathMetrics metrics = fullPath.computeMetrics();
        final Path revealedPath = Path();
        for (final ui.PathMetric metric in metrics) {
          revealedPath.addPath(
            metric.extractPath(0.0, metric.length * progress),
            Offset.zero,
          );
        }

        // Draw line
        final Paint linePaint = Paint()
          ..color = playerColor
          ..strokeWidth = 2.5
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round;
        canvas.drawPath(revealedPath, linePaint);
      } else {
        // Draw full path with outer blur glow
        final Paint glowPaint = Paint()
          ..color = playerColor.withValues(alpha: 0.35)
          ..strokeWidth = 5.0
          ..style = PaintingStyle.stroke
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4.0);
        canvas.drawPath(fullPath, glowPaint);

        final Paint linePaint = Paint()
          ..color = playerColor
          ..strokeWidth = 2.5
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round;
        canvas.drawPath(fullPath, linePaint);
      }
    }

    // Scrub cursor line
    if (hoveredRound != null) {
      final double scrubX = hoveredRound! * xStep;
      final Paint cursorPaint = Paint()
        ..color = Palette.accent.withValues(alpha: 0.6)
        ..strokeWidth = 1.5;
      canvas.drawLine(
        Offset(scrubX, 0),
        Offset(scrubX, size.height),
        cursorPaint,
      );
    }
  }

  @override
  bool shouldRepaint(_TerritoryGraphPainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.hoveredRound != hoveredRound ||
        oldDelegate.timelineData != timelineData;
  }
}
