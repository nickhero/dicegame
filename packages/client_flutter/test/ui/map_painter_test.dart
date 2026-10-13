import 'dart:ui' as ui;

import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/board_background_painter.dart';
import 'package:client_flutter/ui/game/painters/highlight_painter.dart';
import 'package:client_flutter/ui/game/painters/map_painter.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState({GridType gridType = GridType.square}) {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 4,
      cells: const <Point>[Point(0, 0), Point(1, 0)],
      neighbors: const <int>{1},
      gridType: gridType,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[Point(2, 0), Point(2, 1)],
      neighbors: const <int>{0},
      gridType: gridType,
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'P0', isHuman: true, color: 0x5E9BFF),
    Player.create(id: 1, name: 'P1', isHuman: false, color: 0xFF6E88),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 123,
    config: GameConfig(gridType: gridType, alliances: true),
    allianceState: createAllianceState(2),
  );
}

void main() {
  group('Layered Map Painters (Ticket 04.3)', () {
    test('BoardBackgroundPainter paints radial vignette without error', () {
      final ui.PictureRecorder recorder = ui.PictureRecorder();
      final Canvas canvas = Canvas(recorder);
      const BoardBackgroundPainter painter = BoardBackgroundPainter();

      painter.paint(canvas, const Size(800.0, 600.0));
      final ui.Picture pic = recorder.endRecording();
      expect(pic, isNotNull);
      pic.dispose();
    });

    test('MapPainter records Picture and caches drawing across identical frames', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      const Size size = Size(800.0, 600.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: size,
        mapBounds: pathBuilder.mapBounds,
      );

      final MapPainter painter1 = MapPainter(
        pathBuilder: pathBuilder,
        viewport: viewport,
        state: state,
      );

      final ui.PictureRecorder recorder1 = ui.PictureRecorder();
      final Canvas canvas1 = Canvas(recorder1);
      painter1.paint(canvas1, size);
      final ui.Picture pic1 = recorder1.endRecording();
      pic1.dispose();

      // Paint again with identical state — shouldRepaint is false
      final MapPainter painter2 = MapPainter(
        pathBuilder: pathBuilder,
        viewport: viewport,
        state: state,
      );
      expect(painter2.shouldRepaint(painter1), isFalse);

      // State changes owner — shouldRepaint becomes true
      state.territories[1].ownerIndex = 0;
      final MapPainter painter3 = MapPainter(
        pathBuilder: pathBuilder,
        viewport: viewport,
        state: state,
      );
      expect(painter3.shouldRepaint(painter1), isTrue);
    });

    test('HighlightPainter paints selection, targets, and win-odds border projection', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      const Size size = Size(800.0, 600.0);
      final MapViewport viewport = MapViewport.fit(
        canvasSize: size,
        mapBounds: pathBuilder.mapBounds,
      );

      final HighlightPainter painter = HighlightPainter(
        pathBuilder: pathBuilder,
        viewport: viewport,
        state: state,
        selectedTerritoryId: 0,
        highlightedTargetIds: const <int>{1},
        hoveredTerritoryId: 1,
        hoveredWinOdds: 0.72,
        pulsePhase: 0.5,
      );

      final ui.PictureRecorder recorder = ui.PictureRecorder();
      final Canvas canvas = Canvas(recorder);
      painter.paint(canvas, size);
      final ui.Picture pic = recorder.endRecording();
      expect(pic, isNotNull);
      pic.dispose();
    });

    test('oddsColor correctly maps win probabilities to semantic colors', () {
      expect(oddsColor(0.20), Palette.defeat);
      expect(oddsColor(0.50), Palette.warning);
      expect(oddsColor(0.85), Palette.victory);
    });
  });
}
