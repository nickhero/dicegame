import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/map_painter.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/game/shaders/shader_registry.dart';
import 'package:client_flutter/ui/game/shaders/fog_mask_builder.dart';

GameState _createTestState() {
  final territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 4,
      cells: const <Point>[Point(0, 0), Point(1, 0)],
      neighbors: const <int>{1},
      gridType: GridType.square,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[Point(2, 0), Point(2, 1)],
      neighbors: const <int>{0},
      gridType: GridType.square,
    ),
  ];

  final players = <Player>[
    Player.create(id: 0, name: 'P0', isHuman: true, color: 0x5E9BFF),
    Player.create(id: 1, name: 'P1', isHuman: false, color: 0xFF6E88),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 123,
    config: const GameConfig(gridType: GridType.square),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('ShaderRegistry', () {
    test('load() successfully compiles runtime shaders or handles fallback', () async {
      ShaderRegistry.reset();
      expect(ShaderRegistry.isSupported, isFalse);
      expect(ShaderRegistry.fogProgram, isNull);
      expect(ShaderRegistry.boardProgram, isNull);

      await ShaderRegistry.load();

      // In Flutter test environment, bundled runtime effect shaders compile into FragmentProgram instances
      expect(ShaderRegistry.isSupported, isTrue);
      expect(ShaderRegistry.fogProgram, isNotNull);
      expect(ShaderRegistry.boardProgram, isNotNull);
    });
  });

  group('FogMaskBuilder', () {
    late GameState state;
    late TerritoryPathBuilder pathBuilder;
    late FogMaskBuilder maskBuilder;

    setUp(() {
      state = _createTestState();
      pathBuilder = TerritoryPathBuilder(territories: state.territories);
      maskBuilder = FogMaskBuilder(pathBuilder: pathBuilder);
    });

    tearDown(() {
      maskBuilder.dispose();
    });

    test('buildMask handles empty size gracefully', () {
      final mask = maskBuilder.buildMask(
        visibleTerritoryIds: {0},
        allTerritoryIds: [0, 1],
        size: Size.zero,
      );
      expect(mask, isNull);
    });

    test('buildMask runs and caches for valid dimensions', () {
      final mask = maskBuilder.buildMask(
        visibleTerritoryIds: {0},
        allTerritoryIds: [0, 1],
        size: const Size(200, 200),
      );
      expect(maskBuilder.currentMask, equals(mask));
    });
  });

  group('MapPainter with Shaders Fallback & Shaders Active', () {
    test('paints L0 slate and L7 fog without throwing', () {
      final state = _createTestState();
      final pathBuilder = TerritoryPathBuilder(territories: state.territories);
      const size = Size(200, 200);
      final viewport = MapViewport.fit(
        canvasSize: size,
        mapBounds: pathBuilder.mapBounds,
      );

      final painter = MapPainter(
        pathBuilder: pathBuilder,
        viewport: viewport,
        state: state,
        visibleTerritoryIds: const {0}, // Territory 1 in fog
      );

      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder);
      painter.paint(canvas, size);
      final picture = recorder.endRecording();
      expect(picture, isNotNull);
      picture.dispose();
    });
  });
}
