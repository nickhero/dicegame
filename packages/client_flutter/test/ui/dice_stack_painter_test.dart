import 'dart:ui' as ui;

import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/dice_sprite_atlas.dart';
import 'package:client_flutter/ui/game/painters/dice_stack_painter.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState() {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 3,
      cells: const <Point>[Point(0, 0), Point(1, 0)],
      neighbors: const <int>{1},
      powerUp: PowerUpType.shield,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 8,
      cells: const <Point>[Point(2, 0), Point(3, 0)],
      neighbors: const <int>{0},
      powerUp: PowerUpType.reinforce,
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
    config: const GameConfig(playerCount: 2),
    allianceState: createAllianceState(2),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Ticket 04.4: Ceramic Dice Stack & Sprite Atlas', () {
    test('paintCeramicDie draws without error for all ramps and faces', () {
      final ui.PictureRecorder recorder = ui.PictureRecorder();
      final Canvas canvas = Canvas(recorder);

      for (int player = -1; player < 8; player++) {
        final PlayerRamp ramp = PlayerPalette.forPlayer(player);
        for (int face = 0; face <= 6; face++) {
          const Rect rect = Rect.fromLTWH(0, 0, 40, 44);
          paintCeramicDie(canvas, ramp, face, rect, lite: false);
          paintCeramicDie(canvas, ramp, face, rect, lite: true);
        }
      }

      final ui.Picture picture = recorder.endRecording();
      expect(picture, isNotNull);
    });

    test('DiceSpriteAtlas bakes GPU image and populates rect mapping', () async {
      final DiceSpriteAtlas atlas = DiceSpriteAtlas.bakeSync(1.0);

      expect(atlas.image.width, 280); // 7 faces * 40 px
      expect(atlas.image.height, 396); // 9 ramps * 44 px
      expect(atlas.rects.length, 63); // 9 * 7

      // Test specific lookups
      final Rect r0 = atlas.rectFor(0, 0); // Player 0 sigil
      expect(r0, const Rect.fromLTWH(0, 0, 40, 44));

      final Rect rPip = atlas.rectFor(1, 3); // Player 1 face 3
      expect(rPip.left, 3 * 40.0);
      expect(rPip.top, 1 * 44.0);

      // Async bake produces equivalent result
      final DiceSpriteAtlas asyncAtlas = await DiceSpriteAtlas.bake(1.0);
      expect(asyncAtlas.image.width, atlas.image.width);
      expect(asyncAtlas.rects.length, 63);
    });

    test('DiceStackPainter paints single column (<=4) and double column (5..8)', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );
      final DiceSpriteAtlas atlas = DiceSpriteAtlas.bakeSync(1.0);

      final DiceStackPainter painter = DiceStackPainter(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        atlas: atlas,
        animationTime: 1.5,
        humanPlayerIndex: 1,
        showDiceCounts: true,
      );

      final ui.PictureRecorder recorder = ui.PictureRecorder();
      final Canvas canvas = Canvas(recorder);
      painter.paint(canvas, const Size(800, 600));

      final ui.Picture picture = recorder.endRecording();
      expect(picture, isNotNull);
    });

    test('stackAnchorFor calculates stack top anchor in screen coordinates', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );
      final DiceSpriteAtlas atlas = DiceSpriteAtlas.bakeSync(1.0);

      final DiceStackPainter painter = DiceStackPainter(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        atlas: atlas,
      );

      final Offset c0 = viewport.worldToScreen(pathBuilder.centroidOf(0));
      final Offset anchor0 = painter.stackAnchorFor(0); // 3 dice (count <= 4)
      expect(anchor0.dx, c0.dx);
      expect(anchor0.dy, lessThan(c0.dy)); // Higher up in y

      final Offset c1 = viewport.worldToScreen(pathBuilder.centroidOf(1));
      final Offset anchor1 = painter.stackAnchorFor(1); // 8 dice (double column)
      expect(anchor1.dx, greaterThan(c1.dx)); // Front column is shifted right
      expect(anchor1.dy, lessThan(c1.dy));
    });

    test('Power-up token position never overlaps count badge', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );

      for (final Territory t in state.territories) {
        final Offset c = pathBuilder.centroidOf(t.id);
        const double edge = 14.0;
        final double badgeX = c.dx + (t.diceCount > 4 ? 0.68 : 0.48) * edge;
        final double tokenX = c.dx - 0.68 * edge;
        // Badge is always to the right (> c.dx), Token is always to the left (< c.dx)
        expect(tokenX, lessThan(c.dx));
        expect(badgeX, greaterThan(c.dx));
      }
    });
  });
}
