import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/screens/game_screen.dart';
import 'package:client_flutter/ui/screens/hud/end_turn_orb.dart';
import 'package:client_flutter/ui/screens/hud/event_toasts.dart';
import 'package:client_flutter/ui/screens/hud/player_ribbon.dart';
import 'package:client_flutter/ui/screens/hud/territory_inspector.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState({
  int activePlayerIndex = 0,
  int? selectedTerritoryId,
  bool player1IsHuman = false,
}) {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 4,
      cells: const <Point>[Point(0, 0), Point(1, 0)],
      neighbors: const <int>{1},
      powerUp: PowerUpType.reinforce,
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[Point(2, 0), Point(3, 0)],
      neighbors: const <int>{0},
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'Alice', isHuman: true, color: 0x5E9BFF),
    Player.create(id: 1, name: 'Bob', isHuman: player1IsHuman, color: 0xFF6E88),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 42,
    config: const GameConfig(playerCount: 2, undoEnabled: true),
    allianceState: createAllianceState(2),
  ).copyWith(
    currentPlayerIndex: activePlayerIndex,
    selectedTerritoryId: selectedTerritoryId,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Widget buildGameScreen({
    required LocalGameController controller,
    VoidCallback? onSurrender,
    Size size = const Size(1440.0, 900.0),
  }) {
    return MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(size: size),
        child: SizedBox(
          width: size.width,
          height: size.height,
          child: GameScreen(
            controller: controller,
            onSurrender: onSurrender,
          ),
        ),
      ),
    );
  }

  group('Ticket 05.4: In-Game Screen & Floating Glass HUD', () {
    testWidgets('Renders HUD islands and measures idle HUD footprint <= 10% on desktop and mobile', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState();
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      // Desktop test (1440x900)
      await tester.pumpWidget(
        buildGameScreen(
          controller: controller,
          size: const Size(1440.0, 900.0),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(PlayerRibbon), findsOneWidget);
      expect(find.byType(EndTurnOrb), findsOneWidget);
      expect(find.byType(IconButton), findsOneWidget); // Pause button

      final RenderBox ribbonBox = tester.renderObject(find.byType(PlayerRibbon));
      final RenderBox orbBox = tester.renderObject(find.byType(EndTurnOrb));
      final RenderBox pauseBox = tester.renderObject(find.byType(IconButton));

      final double desktopHudArea = (ribbonBox.size.width * ribbonBox.size.height) +
          (orbBox.size.width * orbBox.size.height) +
          (pauseBox.size.width * pauseBox.size.height);
      const double desktopTotalArea = 1440.0 * 900.0;
      final double desktopRatio = desktopHudArea / desktopTotalArea;

      expect(desktopRatio, lessThan(0.10)); // <= 10% viewport footprint

      // Mobile test (390x844)
      await tester.pumpWidget(
        buildGameScreen(
          controller: controller,
          size: const Size(390.0, 844.0),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      final RenderBox mobileRibbonBox = tester.renderObject(find.byType(PlayerRibbon));
      final RenderBox mobileOrbBox = tester.renderObject(find.byType(EndTurnOrb));
      final RenderBox mobilePauseBox = tester.renderObject(find.byType(IconButton));

      final double mobileHudArea = (mobileRibbonBox.size.width * mobileRibbonBox.size.height) +
          (mobileOrbBox.size.width * mobileOrbBox.size.height) +
          (mobilePauseBox.size.width * mobilePauseBox.size.height);
      const double mobileTotalArea = 390.0 * 844.0;
      final double mobileRatio = mobileHudArea / mobileTotalArea;

      expect(mobileRatio, lessThan(0.10)); // <= 10% viewport footprint on mobile too
    });

    testWidgets('Human turn: displays END TURN button and handles tap and Space shortcut', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(
        activePlayerIndex: 0,
        player1IsHuman: true,
      );
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      await tester.pumpWidget(buildGameScreen(controller: controller));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.textContaining('END TURN'), findsOneWidget);

      // Tap End Turn
      await tester.tap(find.textContaining('END TURN'));
      await tester.pump(const Duration(milliseconds: 300));

      // After ending turn, active player advanced to player 1
      expect(controller.state.currentPlayerIndex, 1);
    });

    testWidgets('AI turn: displays thinking indicator instead of End Turn button', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(activePlayerIndex: 1);
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      await tester.pumpWidget(buildGameScreen(controller: controller));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.textContaining('Bob is thinking…'), findsOneWidget);
      expect(find.textContaining('END TURN'), findsNothing);
    });

    testWidgets('Cycles game speed via HUD speed button and numeric keys', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(activePlayerIndex: 0);
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      await tester.pumpWidget(buildGameScreen(controller: controller));
      await tester.pump(const Duration(milliseconds: 300));

      expect(controller.gameSpeed, GameSpeed.normal);
      expect(find.text('1×'), findsOneWidget);

      // Tap speed button
      await tester.tap(find.text('1×'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(controller.gameSpeed, GameSpeed.fast);
      expect(find.text('2×'), findsOneWidget);

      // Use numeric key '3'
      await tester.sendKeyEvent(LogicalKeyboardKey.digit3);
      await tester.pump(const Duration(milliseconds: 300));

      expect(controller.gameSpeed, GameSpeed.instant);
      expect(find.text('3×'), findsOneWidget);
    });

    testWidgets('Territory inspector appears when territory is selected and dismisses on close', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(selectedTerritoryId: 0);
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      await tester.pumpWidget(buildGameScreen(controller: controller));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(TerritoryInspector), findsOneWidget);
      expect(find.text('Territory #0'), findsOneWidget);
      expect(find.textContaining('4 Dice'), findsOneWidget);
      expect(find.text('Activate'), findsOneWidget); // Has reinforce power-up

      // Tap close button on inspector
      await tester.tap(find.byTooltip('Deselect'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(controller.state.selectedTerritoryId, isNull);
      expect(find.byType(TerritoryInspector), findsNothing);
    });

    testWidgets('Pause menu opens and can trigger surrender callback', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(activePlayerIndex: 0);
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      bool surrendered = false;

      await tester.pumpWidget(
        buildGameScreen(
          controller: controller,
          onSurrender: () => surrendered = true,
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      // Tap pause button
      await tester.tap(find.byTooltip('Pause Menu'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('Match Paused'), findsOneWidget);
      expect(find.text('Resume Match'), findsOneWidget);
      expect(find.text('Surrender / Exit'), findsOneWidget);

      // Tap Surrender
      await tester.tap(find.text('Surrender / Exit'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(surrendered, isTrue);
    });

    testWidgets('Displays event toasts when battle events occur', (
      WidgetTester tester,
    ) async {
      final GameState state = _createTestState(activePlayerIndex: 0);
      final LocalGameController controller = LocalGameController(
        initialState: state,
        localPlayerIndex: 0,
      );

      await tester.pumpWidget(buildGameScreen(controller: controller));
      await tester.pump(const Duration(milliseconds: 300));

      // Execute attack from territory 0 to 1
      await controller.attack(0, 1);
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(EventToasts), findsOneWidget);
      expect(find.textContaining('P0'), findsOneWidget);
    });
  });
}
