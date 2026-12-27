import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_gesture_detector.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/game/widgets/win_odds_pill.dart';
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
      powerUp: PowerUpType.charge,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[Point(2, 0), Point(3, 0)],
      neighbors: const <int>{0},
      gridType: gridType,
      powerUp: PowerUpType.shield,
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'P0', isHuman: true, color: 0x5E9BFF),
    Player.create(id: 1, name: 'P1', isHuman: false, color: 0xFF6E88),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 42,
    config: GameConfig(gridType: gridType, playerCount: 2),
    allianceState: createAllianceState(2),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Ticket 04.5: Pointer, Touch Hit-Testing & Tactical Previews', () {
    test('hitTest detects exact polygon hits on square grid', () {
      final GameState state = _createTestState(gridType: GridType.square);
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );

      final MapGestureDetector detector = MapGestureDetector(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        onSelectTerritory: (_) {},
        onHoverTerritory: (_) {},
        child: const SizedBox(),
      );

      // Centroid of territory 0
      final Offset c0World = pathBuilder.centroidOf(0);
      final Offset c0Screen = viewport.worldToScreen(c0World);
      expect(detector.hitTest(c0Screen), 0);

      // Centroid of territory 1
      final Offset c1World = pathBuilder.centroidOf(1);
      final Offset c1Screen = viewport.worldToScreen(c1World);
      expect(detector.hitTest(c1Screen), 1);
    });

    test('hitTest detects exact polygon hits on hexagonal grid', () {
      final GameState state = _createTestState(gridType: GridType.hex);
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );

      final MapGestureDetector detector = MapGestureDetector(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        onSelectTerritory: (_) {},
        onHoverTerritory: (_) {},
        child: const SizedBox(),
      );

      final Offset c0Screen = viewport.worldToScreen(pathBuilder.centroidOf(0));
      expect(detector.hitTest(c0Screen), 0);

      final Offset c1Screen = viewport.worldToScreen(pathBuilder.centroidOf(1));
      expect(detector.hitTest(c1Screen), 1);
    });

    test('hitTest falls back to touch slop (fat-finger tolerance <= 14 dp)', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );

      final MapGestureDetector detector = MapGestureDetector(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        onSelectTerritory: (_) {},
        onHoverTerritory: (_) {},
        child: const SizedBox(),
      );

      final Offset c0Screen = viewport.worldToScreen(pathBuilder.centroidOf(0));

      // 8 dp away from centroid (just outside cell boundary or on edge)
      final Offset nearPoint = c0Screen + const Offset(8.0, 0.0);
      expect(detector.hitTest(nearPoint), 0);

      // 400 dp away from anything (far outside)
      const Offset farPoint = Offset(10.0, 10.0);
      expect(detector.hitTest(farPoint), isNull);
    });

    test('isActionable accurately reports territory interactivity', () {
      final GameState state = _createTestState();
      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800, 600),
        mapBounds: pathBuilder.mapBounds,
      );

      // Case A: Nothing selected -> Only current player (P0) with dice > 1 is actionable
      final MapGestureDetector detectorNone = MapGestureDetector(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        selectedTerritoryId: null,
        onSelectTerritory: (_) {},
        onHoverTerritory: (_) {},
        child: const SizedBox(),
      );

      expect(detectorNone.isActionable(0), isTrue); // P0 owned, 4 dice
      expect(detectorNone.isActionable(1), isFalse); // P1 owned (enemy)

      // Case B: Territory 0 selected -> Both self (to deselect) and enemy neighbor 1 (to attack) are actionable
      final MapGestureDetector detectorSelected = MapGestureDetector(
        state: state,
        pathBuilder: pathBuilder,
        viewport: viewport,
        selectedTerritoryId: 0,
        onSelectTerritory: (_) {},
        onHoverTerritory: (_) {},
        child: const SizedBox(),
      );

      expect(detectorSelected.isActionable(0), isTrue); // can deselect
      expect(detectorSelected.isActionable(1), isTrue); // attackable neighbor
    });

    test('estimateWinProbability matches battle probability model with power-ups', () {
      // 4 dice + Charge (+2) vs 2 dice + Shield (+1)
      // Effective: 6 atk vs 3 def -> diff = +3
      final double prob = estimateWinProbability(
        4,
        2,
        attackerPowerUp: PowerUpType.charge,
        defenderPowerUp: PowerUpType.shield,
      );

      // Logistic sigmoid: 1 / (1 + exp(-0.8 * 3 + 0.4)) = 1 / (1 + exp(-2.0)) = 0.880797
      expect(prob, closeTo(0.8808, 0.005));

      // Equal dice without power-ups: diff = 0 -> 1 / (1 + exp(0.4)) = 0.4013
      final double probEqual = estimateWinProbability(3, 3);
      expect(probEqual, closeTo(0.4013, 0.005));
    });

    testWidgets('WinOddsPill renders percentage and glyphs', (WidgetTester tester) async {
      await tester.pumpWidget(
        const Directionality(
          textDirection: TextDirection.ltr,
          child: WinOddsPill(
            winProbability: 0.72,
            attackerSigil: '◆',
            defenderSigil: '▲',
            attackerPowerUp: PowerUpType.charge,
            defenderPowerUp: PowerUpType.shield,
          ),
        ),
      );

      expect(find.text('72%'), findsOneWidget);
      expect(find.text('◆'), findsOneWidget);
      expect(find.text('▲'), findsOneWidget);
      expect(find.text('⚡'), findsOneWidget);
      expect(find.text('🛡'), findsOneWidget);
    });
  });
}
