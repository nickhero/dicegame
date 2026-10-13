import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/map_widget.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState() {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 4,
      cells: const <Point>[Point(0, 0), Point(1, 0)],
      neighbors: const <int>{1},
      powerUp: PowerUpType.charge,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[Point(2, 0), Point(3, 0)],
      neighbors: const <int>{0},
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
    config: const GameConfig(playerCount: 2),
    allianceState: createAllianceState(2),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Ticket 04.6: MapWidget Integration Tests', () {
    testWidgets('MapWidget renders without overflow or layout exceptions', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState();

      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: SizedBox(
            width: 800.0,
            height: 600.0,
            child: MapWidget(state: state),
          ),
        ),
      );

      // Verify no exceptions on initial pump
      expect(tester.takeException(), isNull);
      expect(find.byType(MapWidget), findsOneWidget);
    });

    testWidgets('Tapping an owned territory triggers selection callback / controller', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState();
      int? selectedId;

      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800.0, 600.0),
        mapBounds: pathBuilder.mapBounds,
      );

      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: SizedBox(
            width: 800.0,
            height: 600.0,
            child: MapWidget(
              state: state,
              onSelectTerritory: (int? id) {
                selectedId = id;
              },
            ),
          ),
        ),
      );

      // Tap on centroid of territory 0 (P0 owned, 4 dice)
      final Offset screenTarget = viewport.worldToScreen(pathBuilder.centroidOf(0));
      await tester.tapAt(screenTarget);
      await tester.pump();

      expect(selectedId, 0);
    });

    testWidgets('LocalGameController integration: select territory and execute attack', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState();
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
        territories: state.territories,
      );
      final MapViewport viewport = MapViewport.fit(
        canvasSize: const Size(800.0, 600.0),
        mapBounds: pathBuilder.mapBounds,
      );

      // Create a reactive state wrapper to re-pump on controller state change
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: ValueListenableBuilder<GameState>(
            valueListenable: controller.stateListenable,
            builder: (BuildContext context, GameState currentState, _) {
              return SizedBox(
                width: 800.0,
                height: 600.0,
                child: MapWidget(
                  state: currentState,
                  controller: controller,
                ),
              );
            },
          ),
        ),
      );

      // Step 1: Tap territory 0 to select it as attacker
      final Offset t0Screen = viewport.worldToScreen(pathBuilder.centroidOf(0));
      await tester.tapAt(t0Screen);
      await tester.pump();

      expect(controller.state.selectedTerritoryId, 0);
      expect(controller.state.highlightedTargetIds, contains(1));

      // Step 2: Tap territory 1 to attack!
      final Offset t1Screen = viewport.worldToScreen(pathBuilder.centroidOf(1));
      await tester.tapAt(t1Screen);
      await tester.pump();

      // Controller should have executed an attack and updated match state
      expect(controller.timeline.battles.length, 1);
      final BattleRecord battle = controller.timeline.battles.first;
      expect(battle.attackerTerritoryId, 0);
      expect(battle.defenderTerritoryId, 1);
    });

    testWidgets('Highlights update reactively when selected territory changes', (
      WidgetTester tester,
    ) async {
      final GameState stateUnselected = _createTestState();
      final GameState stateSelected = stateUnselected.copyWith(
        selectedTerritoryId: 0,
        highlightedTargetIds: const <int>{1},
      );

      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: SizedBox(
            width: 800.0,
            height: 600.0,
            child: MapWidget(state: stateUnselected),
          ),
        ),
      );

      expect(find.byType(MapWidget), findsOneWidget);

      // Re-pump with selected state
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: SizedBox(
            width: 800.0,
            height: 600.0,
            child: MapWidget(state: stateSelected),
          ),
        ),
      );

      expect(find.byType(MapWidget), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
