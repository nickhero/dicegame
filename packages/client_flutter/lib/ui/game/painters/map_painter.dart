import 'dart:ui' as ui;

import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/game/shaders/shader_registry.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Hash key invalidating the cached static tile picture (L1–L6).
class BoardVisualHash {
  BoardVisualHash({
    required this.owners,
    required this.alliances,
    required this.fogMask,
    required this.size,
    required this.scale,
    required this.translation,
    required this.isLite,
  }) : _hash = Object.hash(
          Object.hashAll(owners),
          Object.hashAll(alliances),
          Object.hashAll(fogMask),
          size,
          scale,
          translation,
          isLite,
        );

  final List<int> owners;
  final List<(int, int)> alliances;
  final Set<int> fogMask;
  final Size size;
  final double scale;
  final Offset translation;
  final bool isLite;
  final int _hash;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is BoardVisualHash && other._hash == _hash;
  }

  @override
  int get hashCode => _hash;
}

/// CustomPainter rendering physical raised game tiles on slate (Ticket 04.3, 06.7).
///
/// Records layers L0–L7 into a GPU-resident [ui.Picture] and replays it with
/// a single [Canvas.drawPicture] call.
class MapPainter extends CustomPainter {
  MapPainter({
    required this.pathBuilder,
    required this.viewport,
    required this.state,
    this.isLiteTier = false,
    this.visibleTerritoryIds,
    this.fogMaskImage,
    this.animationTime = 0.0,
  }) : currentHash = BoardVisualHash(
          owners: <int>[
            for (final Territory t in state.territories) t.ownerIndex,
          ],
          alliances: state.allianceState != null
              ? <(int, int)>[
                  for (final AlliancePact a in state.allianceState!.alliances)
                    if (a.isActive) (a.playerA, a.playerB),
                ]
              : const <(int, int)>[],
          fogMask: visibleTerritoryIds ?? const <int>{},
          size: viewport.canvasSize,
          scale: viewport.scale,
          translation: viewport.translation,
          isLite: isLiteTier,
        );

  final TerritoryPathBuilder pathBuilder;
  final MapViewport viewport;
  final GameState state;
  final bool isLiteTier;
  final Set<int>? visibleTerritoryIds;
  final ui.Image? fogMaskImage;
  final double animationTime;
  final BoardVisualHash currentHash;

  static ui.Picture? _cachedPicture;
  static BoardVisualHash? _cachedHash;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width <= 0 || size.height <= 0 || state.territories.isEmpty) {
      return;
    }

    if (_cachedPicture == null || _cachedHash != currentHash) {
      _cachedPicture?.dispose();
      _cachedPicture = _recordBoardPicture(size);
      _cachedHash = currentHash;
    }

    canvas.drawPicture(_cachedPicture!);
  }

  ui.Picture _recordBoardPicture(Size size) {
    final ui.PictureRecorder recorder = ui.PictureRecorder();
    final Canvas canvas = Canvas(recorder, Offset.zero & size);

    // L0: Procedural slate board background
    if (ShaderRegistry.boardProgram != null && !isLiteTier) {
      final shader = ShaderRegistry.boardProgram!.fragmentShader()
        ..setFloat(0, size.width)
        ..setFloat(1, size.height);
      canvas.drawRect(Offset.zero & size, Paint()..shader = shader);
    } else {
      final boardPaint = Paint()
        ..shader = const RadialGradient(
          center: Alignment.center,
          radius: 0.9,
          colors: [Palette.boardLift, Palette.board],
        ).createShader(Offset.zero & size);
      canvas.drawRect(Offset.zero & size, boardPaint);
    }

    // Apply viewport transform so world paths scale and position accurately
    canvas.save();
    canvas.translate(viewport.translation.dx, viewport.translation.dy);
    canvas.scale(viewport.scale, viewport.scale);

    // Sort territories in ascending centroid-Y order (painter's algorithm for extrusion)
    final List<Territory> sortedTerritories =
        List<Territory>.of(state.territories)
          ..sort((Territory a, Territory b) {
            final double yA = pathBuilder.centroidOf(a.id).dy;
            final double yB = pathBuilder.centroidOf(b.id).dy;
            return yA.compareTo(yB);
          });

    // L1: Tile contact shadows
    final Paint shadowPaint = Paint()
      ..color = const Color(0x66000000) // #000 @ 40%
      ..maskFilter = isLiteTier
          ? null
          : const MaskFilter.blur(BlurStyle.normal, 3.0);

    for (final Territory t in sortedTerritories) {
      final Path path = pathBuilder.pathOf(t.id);
      canvas.drawPath(path.shift(const Offset(2.0, 4.0)), shadowPaint);
    }

    // L2: Tile side wall extrusion (depth 3.5 dp)
    const double wallHeight = 3.5;
    for (final Territory t in sortedTerritories) {
      final PlayerRamp ramp = PlayerPalette.forPlayer(t.ownerIndex);
      final Path path = pathBuilder.pathOf(t.id);
      final Paint wallPaint = Paint()..color = ramp.deep;
      canvas.drawPath(path.shift(const Offset(0.0, wallHeight)), wallPaint);
    }

    // L3 & L4: Tile top faces, bevels, and inner shade
    for (final Territory t in sortedTerritories) {
      final PlayerRamp ramp = PlayerPalette.forPlayer(t.ownerIndex);
      final Path path = pathBuilder.pathOf(t.id);
      final Rect bounds = pathBuilder.boundsOf(t.id);

      // L3: Radial gradient top face fill
      final Paint topFacePaint = Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.35, -0.45),
          radius: 0.85,
          colors: <Color>[
            Color.lerp(ramp.light, ramp.base, 0.3)!,
            ramp.base,
            Color.lerp(ramp.base, ramp.deep, 0.25)!,
          ],
          stops: const <double>[0.0, 0.6, 1.0],
        ).createShader(bounds);

      canvas.drawPath(path, topFacePaint);

      // L4: Bevel / rim light + inner shade
      _paintBevel(canvas, path, bounds, ramp);
    }

    // L5: Gutters (recessed joints between territories)
    final Paint gutterPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4 / viewport.scale.clamp(0.5, 2.0)
      ..color = Palette.gutter;

    for (final Territory t in sortedTerritories) {
      final Path perim = pathBuilder.perimeterOf(t.id);
      canvas.drawPath(perim, gutterPaint);
    }

    // L6: Alliance seams
    if (state.allianceState != null) {
      final Paint alliancePaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.0 / viewport.scale.clamp(0.5, 2.0)
        ..color = Palette.accent.withValues(alpha: 0.75);

      for (final AlliancePact pact in state.allianceState!.alliances) {
        if (!pact.isActive) continue;
        final Path seam = pathBuilder.sharedBorder(pact.playerA, pact.playerB);
        if (seam.computeMetrics().isNotEmpty) {
          canvas.drawPath(seam, alliancePaint);
        }
      }
    }

    canvas.restore();

    // L7: Fog of War overlay (for territories not in visibleTerritoryIds)
    if (visibleTerritoryIds != null) {
      if (ShaderRegistry.fogProgram != null && fogMaskImage != null && !isLiteTier) {
        final fogShader = ShaderRegistry.fogProgram!.fragmentShader()
          ..setFloat(0, size.width)
          ..setFloat(1, size.height)
          ..setFloat(2, animationTime)
          ..setImageSampler(0, fogMaskImage!);
        canvas.drawRect(Offset.zero & size, Paint()..shader = fogShader);
      } else {
        // Fallback procedural fog in world coordinates
        canvas.save();
        canvas.translate(viewport.translation.dx, viewport.translation.dy);
        canvas.scale(viewport.scale, viewport.scale);
        final Paint fogPaint = Paint()
          ..color = Palette.board.withValues(alpha: 0.85);

        for (final Territory t in sortedTerritories) {
          if (!visibleTerritoryIds!.contains(t.id)) {
            final Path path = pathBuilder.pathOf(t.id);
            canvas.drawPath(path, fogPaint);
          }
        }
        canvas.restore();
      }
    }

    return recorder.endRecording();
  }

  void _paintBevel(
    Canvas canvas,
    Path tile,
    Rect bounds,
    PlayerRamp ramp,
  ) {
    canvas.save();
    canvas.clipPath(tile);

    // 1. Top-left rim highlight
    final Paint rimPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0
      ..color = ramp.light.withValues(alpha: 0.55)
      ..maskFilter = isLiteTier
          ? null
          : const MaskFilter.blur(BlurStyle.normal, 1.2);

    canvas.drawPath(tile.shift(const Offset(1.2, 1.6)), rimPaint);

    // 2. Bottom-right inner shadow (diff ring)
    if (!isLiteTier) {
      final Path ring = Path.combine(
        PathOperation.difference,
        Path()..addRect(bounds.inflate(16)),
        tile.shift(const Offset(-2.0, -2.6)),
      );

      final Paint shadePaint = Paint()
        ..color = ramp.deep.withValues(alpha: 0.65)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.0);

      canvas.drawPath(ring, shadePaint);
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant MapPainter oldDelegate) {
    return oldDelegate.currentHash != currentHash;
  }
}
