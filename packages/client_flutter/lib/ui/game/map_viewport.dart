import 'dart:math' as math;

import 'package:flutter/widgets.dart';

/// Responsive viewport transformation system for auto-fitting, centering,
/// scaling, and converting coordinates between screen and world space (Ticket 04.2).
class MapViewport {
  const MapViewport({
    required this.canvasSize,
    required this.mapBounds,
    this.occlusion = EdgeInsets.zero,
    this.scale = 1.0,
    this.translation = Offset.zero,
    this.paddingFraction = 0.94,
    this.tableTilt = Offset.zero,
  });

  /// Total available canvas dimensions.
  final Size canvasSize;

  /// World bounding rectangle of all territories on the board.
  final Rect mapBounds;

  /// Occlusion insets reported by floating HUD glass panels (DS §1, §7).
  final EdgeInsets occlusion;

  /// Uniform zoom scale factor mapping world coordinates to screen.
  final double scale;

  /// Screen translation offset `(dx, dy)`.
  final Offset translation;

  /// Fraction of available unoccluded space filled by the map (0.0–1.0).
  final double paddingFraction;

  /// Normalized desktop table tilt `(tiltX, tiltY)` in range -1.0..+1.0.
  final Offset tableTilt;

  /// Computes an auto-fitted, centered [MapViewport] for [canvasSize] and [mapBounds].
  factory MapViewport.fit({
    required Size canvasSize,
    required Rect mapBounds,
    EdgeInsets occlusion = EdgeInsets.zero,
    double paddingFraction = 0.94,
    Offset tableTilt = Offset.zero,
  }) {
    if (canvasSize.width <= 0 ||
        canvasSize.height <= 0 ||
        mapBounds.width <= 0 ||
        mapBounds.height <= 0) {
      return MapViewport(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
        occlusion: occlusion,
        scale: 1.0,
        translation: Offset.zero,
        paddingFraction: paddingFraction,
        tableTilt: tableTilt,
      );
    }

    final double availableW = math.max(
      10.0,
      canvasSize.width - occlusion.left - occlusion.right,
    );
    final double availableH = math.max(
      10.0,
      canvasSize.height - occlusion.top - occlusion.bottom,
    );

    final double scaleX = (availableW * paddingFraction) / mapBounds.width;
    final double scaleY = (availableH * paddingFraction) / mapBounds.height;
    final double uniformScale = math.min(scaleX, scaleY);

    // Target center in screen space: center of the unoccluded viewport rect
    final double targetCenterX = occlusion.left + availableW / 2.0;
    final double targetCenterY = occlusion.top + availableH / 2.0;

    // translation = targetScreenCenter - worldCenter * scale
    final double dx = targetCenterX - mapBounds.center.dx * uniformScale;
    final double dy = targetCenterY - mapBounds.center.dy * uniformScale;

    return MapViewport(
      canvasSize: canvasSize,
      mapBounds: mapBounds,
      occlusion: occlusion,
      scale: uniformScale,
      translation: Offset(dx, dy),
      paddingFraction: paddingFraction,
      tableTilt: tableTilt,
    );
  }

  /// Converts a screen pixel point to world coordinates.
  Offset screenToWorld(Offset screenPoint) {
    if (scale <= 0) return Offset.zero;
    return Offset(
      (screenPoint.dx - translation.dx) / scale,
      (screenPoint.dy - translation.dy) / scale,
    );
  }

  /// Converts a world coordinate to screen pixel coordinates.
  Offset worldToScreen(Offset worldPoint) {
    return Offset(
      worldPoint.dx * scale + translation.dx,
      worldPoint.dy * scale + translation.dy,
    );
  }

  /// Converts a world rectangle to screen pixel bounds.
  Rect worldToScreenRect(Rect worldRect) {
    final Offset tl = worldToScreen(worldRect.topLeft);
    final Offset br = worldToScreen(worldRect.bottomRight);
    return Rect.fromPoints(tl, br);
  }

  /// Converts a screen rectangle to world bounds.
  Rect screenToWorldRect(Rect screenRect) {
    final Offset tl = screenToWorld(screenRect.topLeft);
    final Offset br = screenToWorld(screenRect.bottomRight);
    return Rect.fromPoints(tl, br);
  }

  /// Returns the 4x4 matrix transformation corresponding to this viewport.
  Matrix4 toMatrix4() {
    final Matrix4 matrix = Matrix4.identity()
      ..translateByDouble(translation.dx, translation.dy, 0.0, 1.0)
      ..scaleByDouble(scale, scale, 1.0, 1.0);

    if (tableTilt != Offset.zero) {
      matrix
        ..setEntry(3, 2, 0.0006)
        ..rotateX(-0.04 * tableTilt.dy)
        ..rotateY(0.04 * tableTilt.dx);
    }

    return matrix;
  }

  MapViewport copyWith({
    Size? canvasSize,
    Rect? mapBounds,
    EdgeInsets? occlusion,
    double? scale,
    Offset? translation,
    double? paddingFraction,
    Offset? tableTilt,
  }) {
    return MapViewport(
      canvasSize: canvasSize ?? this.canvasSize,
      mapBounds: mapBounds ?? this.mapBounds,
      occlusion: occlusion ?? this.occlusion,
      scale: scale ?? this.scale,
      translation: translation ?? this.translation,
      paddingFraction: paddingFraction ?? this.paddingFraction,
      tableTilt: tableTilt ?? this.tableTilt,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is MapViewport &&
        other.canvasSize == canvasSize &&
        other.mapBounds == mapBounds &&
        other.occlusion == occlusion &&
        other.scale == scale &&
        other.translation == translation &&
        other.paddingFraction == paddingFraction &&
        other.tableTilt == tableTilt;
  }

  @override
  int get hashCode => Object.hash(
        canvasSize,
        mapBounds,
        occlusion,
        scale,
        translation,
        paddingFraction,
        tableTilt,
      );
}

/// Camera controller managing pan/zoom interactions and cinematic battle focus (Ticket 04.2).
class MapCameraController extends ChangeNotifier {
  MapCameraController({
    TransformationController? transformationController,
    this.minScale = 1.0,
    this.maxScale = 2.5,
  }) : transformationController =
            transformationController ?? TransformationController();

  final TransformationController transformationController;
  final double minScale;
  final double maxScale;

  Matrix4 get value => transformationController.value;
  set value(Matrix4 newValue) {
    transformationController.value = newValue;
    notifyListeners();
  }

  /// Resets the camera transformation to identity (auto-fit).
  void reset() {
    value = Matrix4.identity();
  }

  /// Whether the camera is currently zoomed in past baseline.
  bool get isZoomed =>
      (transformationController.value.getMaxScaleOnAxis() - 1.0).abs() > 0.05;

  /// Focuses and punches the camera in onto [worldRect] (e.g. active battle stage).
  void focusOn(
    Rect worldRect,
    MapViewport viewport, {
    double zoomMultiplier = 1.25,
  }) {
    final Offset screenTarget = viewport.worldToScreen(worldRect.center);
    final double currentScale =
        transformationController.value.getMaxScaleOnAxis();
    final double targetScale =
        (currentScale * zoomMultiplier).clamp(minScale, maxScale);

    // Zoom centered on screenTarget
    final double scaleDelta = targetScale / currentScale;
    final Matrix4 next = transformationController.value.clone();
    next.translateByDouble(screenTarget.dx, screenTarget.dy, 0.0, 1.0);
    next.scaleByDouble(scaleDelta, scaleDelta, 1.0, 1.0);
    next.translateByDouble(-screenTarget.dx, -screenTarget.dy, 0.0, 1.0);

    value = next;
  }

  /// Toggles between 1.0× baseline and 1.8× around [screenPoint] on double tap.
  void toggleDoubleTapZoom(Offset screenPoint) {
    final double currentScale =
        transformationController.value.getMaxScaleOnAxis();
    if ((currentScale - 1.0).abs() > 0.15) {
      reset();
    } else {
      const double targetScale = 1.8;
      final double scaleDelta = targetScale / currentScale;
      final Matrix4 next = Matrix4.identity();
      next.translateByDouble(screenPoint.dx, screenPoint.dy, 0.0, 1.0);
      next.scaleByDouble(scaleDelta, scaleDelta, 1.0, 1.0);
      next.translateByDouble(-screenPoint.dx, -screenPoint.dy, 0.0, 1.0);
      value = next;
    }
  }

  @override
  void dispose() {
    transformationController.dispose();
    super.dispose();
  }
}
