import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/screens/game_over/stat_tile.dart';
import 'package:client_flutter/ui/screens/game_over/territory_graph.dart';
import 'package:client_flutter/ui/screens/game_over_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createFinishedState({required int winnerId}) {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: winnerId,
      diceCount: 8,
      cells: const <Point>[Point(0, 0)],
      neighbors: const <int>{1},
    ),
    Territory(
      id: 1,
      ownerIndex: winnerId,
      diceCount: 6,
      cells: const <Point>[Point(1, 0)],
      neighbors: const <int>{0},
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'Alice', isHuman: true, color: 0x5E9BFF),
    Player.create(id: 1, name: 'Bob', isHuman: false, color: 0xFF6E88),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 42,
    config: const GameConfig(playerCount: 2),
    allianceState: createAllianceState(2),
  ).copyWith(
    phase: GamePhase.gameOver,
    winner: winnerId,
  );
}

MatchTimeline _createPopulatedTimeline(GameState state) {
  final MatchTimeline timeline = MatchTimeline(state);
  // Add some round snapshots to populate graph data
  timeline.recordRoundSnapshot(state);
  timeline.recordRoundSnapshot(state);
  return timeline;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Ticket 05.6: Game Over Screen & Cinematic End Card', () {
    testWidgets('Displays VICTORY title and winner card when human player wins', (
      WidgetTester tester,
    ) async {
      final GameState state = _createFinishedState(winnerId: 0);
      final MatchTimeline timeline = _createPopulatedTimeline(state);

      await tester.pumpWidget(
        MaterialApp(
          home: GameOverScreen(
            state: state,
            timeline: timeline,
            localPlayerIndex: 0, // Alice won
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('VICTORY'), findsOneWidget);
      expect(find.text('ALICE'), findsOneWidget);
      expect(find.text('SUPREME CONQUEROR'), findsOneWidget);
      expect(find.byType(TerritoryGraph), findsOneWidget);
      expect(find.byType(StatTile), findsWidgets);
    });

    testWidgets('Displays DEFEAT title when local human player lost', (
      WidgetTester tester,
    ) async {
      final GameState state = _createFinishedState(winnerId: 1); // Bob won
      final MatchTimeline timeline = _createPopulatedTimeline(state);

      await tester.pumpWidget(
        MaterialApp(
          home: GameOverScreen(
            state: state,
            timeline: timeline,
            localPlayerIndex: 0, // Alice lost
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('DEFEAT'), findsOneWidget);
      expect(find.text('BOB'), findsOneWidget);
    });

    testWidgets('Displays MATCH CONCLUDED title in spectator mode', (
      WidgetTester tester,
    ) async {
      final GameState state = _createFinishedState(winnerId: 1);
      final MatchTimeline timeline = _createPopulatedTimeline(state);

      await tester.pumpWidget(
        MaterialApp(
          home: GameOverScreen(
            state: state,
            timeline: timeline,
            localPlayerIndex: null, // Spectator
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('MATCH CONCLUDED'), findsOneWidget);
    });

    testWidgets('Action buttons invoke their corresponding navigation callbacks', (
      WidgetTester tester,
    ) async {
      final GameState state = _createFinishedState(winnerId: 0);
      final MatchTimeline timeline = _createPopulatedTimeline(state);

      bool playAgainCalled = false;
      bool rematchCalled = false;
      bool newMatchCalled = false;
      bool mainMenuCalled = false;

      tester.view.physicalSize = const Size(1200, 1000);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(
        MaterialApp(
          home: GameOverScreen(
            state: state,
            timeline: timeline,
            localPlayerIndex: 0,
            onPlayAgain: () => playAgainCalled = true,
            onRematch: () => rematchCalled = true,
            onNewMatch: () => newMatchCalled = true,
            onMainMenu: () => mainMenuCalled = true,
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      // Tap Play Again
      await tester.tap(find.text('Play Again'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(playAgainCalled, isTrue);

      // Tap Rematch Same Map
      await tester.tap(find.text('Rematch Same Map'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(rematchCalled, isTrue);

      // Tap New Setup
      await tester.tap(find.text('New Setup'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(newMatchCalled, isTrue);

      // Tap Main Menu
      await tester.tap(find.text('Main Menu'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(mainMenuCalled, isTrue);
    });

    testWidgets('Tap to skip completes animation progress', (
      WidgetTester tester,
    ) async {
      final GameState state = _createFinishedState(winnerId: 0);
      final MatchTimeline timeline = _createPopulatedTimeline(state);

      await tester.pumpWidget(
        MaterialApp(
          home: GameOverScreen(
            state: state,
            timeline: timeline,
            localPlayerIndex: 0,
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 100));

      // Tap anywhere on the screen
      await tester.tap(find.byType(GameOverScreen));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('CONQUEST TIMELINE'), findsOneWidget);
    });
  });
}
