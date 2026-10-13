import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../map_viewport.dart';
import '../painters/territory_path_builder.dart';

/// Builds and caches a low-resolution binary mask image of fogged territories (Ticket 06.7).
class FogMaskBuilder {
  FogMaskBuilder({required this.pathBuilder});

  final TerritoryPathBuilder pathBuilder;

  ui.Image? _cachedMask;
  Set<int>? _lastVisibleIds;
  Size? _lastSize;
  MapViewport? _lastViewport;

  ui.Image? get currentMask => _cachedMask;

  /// Updates and re-renders the mask only if visibility, size, or viewport has changed.
  ui.Image? buildMask({
    required Set<int> visibleTerritoryIds,
    required List<int> allTerritoryIds,
    required Size size,
    MapViewport? viewport,
    double downscale = 0.25,
  }) {
    if (size.width <= 0 || size.height <= 0) return null;

    final bool isSameVisibility = _lastVisibleIds != null &&
        _lastVisibleIds!.length == visibleTerritoryIds.length &&
        _lastVisibleIds!.containsAll(visibleTerritoryIds);

    if (isSameVisibility &&
        _lastSize == size &&
        _lastViewport == viewport &&
        _cachedMask != null) {
      return _cachedMask;
    }

    _lastVisibleIds = Set<int>.from(visibleTerritoryIds);
    _lastSize = size;
    _lastViewport = viewport;

    final int targetWidth = (size.width * downscale).clamp(32.0, 512.0).toInt();
    final int targetHeight = (size.height * downscale).clamp(32.0, 512.0).toInt();

    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder, Rect.fromLTWH(0, 0, targetWidth.toDouble(), targetHeight.toDouble()));

    // Black background (unfogged)
    canvas.drawRect(
      Rect.fromLTWH(0, 0, targetWidth.toDouble(), targetHeight.toDouble()),
      Paint()..color = Colors.black,
    );

    // Scale canvas to match downscaled dimensions
    final scaleX = targetWidth / size.width;
    final scaleY = targetHeight / size.height;
    canvas.scale(scaleX, scaleY);

    if (viewport != null) {
      canvas.translate(viewport.translation.dx, viewport.translation.dy);
      canvas.scale(viewport.scale, viewport.scale);
    }

    // White fill for fogged territories
    final fogPaint = Paint()..color = Colors.white;
    for (final id in allTerritoryIds) {
      if (!visibleTerritoryIds.contains(id)) {
        final path = pathBuilder.pathOf(id);
        canvas.drawPath(path, fogPaint);
      }
    }

    final picture = recorder.endRecording();
    try {
      _cachedMask?.dispose();
      _cachedMask = picture.toImageSync(targetWidth, targetHeight);
    } catch (_) {
      // In headless testing or environments where toImageSync is unsupported
      _cachedMask = null;
    } finally {
      picture.dispose();
    }

    return _cachedMask;
  }

  void dispose() {
    _cachedMask?.dispose();
    _cachedMask = null;
  }
}
