import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('MapViewport (Ticket 04.2)', () {
    const Rect mapBounds = Rect.fromLTWH(100.0, 50.0, 800.0, 600.0);

    test('calculates accurate auto-fit scale and centers map', () {
      const Size canvasSize = Size(1000.0, 800.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
        paddingFraction: 1.0,
      );

      // Width scale: 1000 / 800 = 1.25. Height scale: 800 / 600 = 1.333
      // Uniform scale is min(1.25, 1.333) = 1.25
      expect(viewport.scale, closeTo(1.25, 0.001));

      // Map center in world: (500, 350)
      // Screen center of map: (500 * 1.25 + dx, 350 * 1.25 + dy)
      // Must equal canvas center (500, 400)
      final Offset screenCenter = viewport.worldToScreen(mapBounds.center);
      expect(screenCenter.dx, closeTo(canvasSize.width / 2.0, 0.001));
      expect(screenCenter.dy, closeTo(canvasSize.height / 2.0, 0.001));
    });

    test('adjusts center when HUD occlusion insets are specified', () {
      const Size canvasSize = Size(1000.0, 1000.0);
      const EdgeInsets occlusion = EdgeInsets.only(top: 100.0, bottom: 200.0);

      final MapViewport viewport = MapViewport.fit(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
        occlusion: occlusion,
        paddingFraction: 1.0,
      );

      // Unoccluded height: 1000 - 100 - 200 = 700
      // Target center Y: 100 + 700 / 2 = 450
      final Offset screenCenter = viewport.worldToScreen(mapBounds.center);
      expect(screenCenter.dx, closeTo(canvasSize.width / 2.0, 0.001));
      expect(screenCenter.dy, closeTo(450.0, 0.001));
    });

    test('bidirectional coordinate conversions are precise inverses', () {
      const Size canvasSize = Size(800.0, 600.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
      );

      const Offset worldPoint = Offset(420.5, 310.25);
      final Offset screenPoint = viewport.worldToScreen(worldPoint);
      final Offset backToWorld = viewport.screenToWorld(screenPoint);

      expect(backToWorld.dx, closeTo(worldPoint.dx, 0.0001));
      expect(backToWorld.dy, closeTo(worldPoint.dy, 0.0001));
    });

    test('rect conversions match point conversions', () {
      const Size canvasSize = Size(800.0, 600.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
      );

      const Rect sampleWorldRect = Rect.fromLTWH(200.0, 150.0, 120.0, 80.0);
      final Rect screenRect = viewport.worldToScreenRect(sampleWorldRect);
      final Rect backToWorld = viewport.screenToWorldRect(screenRect);

      expect(backToWorld.left, closeTo(sampleWorldRect.left, 0.0001));
      expect(backToWorld.top, closeTo(sampleWorldRect.top, 0.0001));
      expect(backToWorld.width, closeTo(sampleWorldRect.width, 0.0001));
      expect(backToWorld.height, closeTo(sampleWorldRect.height, 0.0001));
    });

    test('MapCameraController handles zoom, reset, and double-tap toggle', () {
      final MapCameraController camera = MapCameraController();
      expect(camera.isZoomed, isFalse);

      const Size canvasSize = Size(1000.0, 800.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: canvasSize,
        mapBounds: mapBounds,
      );

      camera.focusOn(
        const Rect.fromLTWH(300, 200, 100, 100),
        viewport,
        zoomMultiplier: 1.5,
      );
      expect(camera.isZoomed, isTrue);

      camera.reset();
      expect(camera.isZoomed, isFalse);

      // Double tap toggles to 1.8x
      camera.toggleDoubleTapZoom(const Offset(500, 400));
      expect(camera.isZoomed, isTrue);

      // Second double tap toggles back to 1.0x
      camera.toggleDoubleTapZoom(const Offset(500, 400));
      expect(camera.isZoomed, isFalse);

      camera.dispose();
    });
  });
}
