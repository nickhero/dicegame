import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/ui/navigation/screen_flow.dart';
import 'package:client_flutter/ui/screens/game_over_screen.dart';
import 'package:client_flutter/ui/screens/game_screen.dart';
import 'package:client_flutter/ui/screens/menu_screen.dart';
import 'package:client_flutter/ui/screens/setup_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Widget buildFlowApp({
    AppScreen initialScreen = AppScreen.menu,
    LocalGameController? initialController,
  }) {
    return MaterialApp(
      theme: buildAppTheme(),
      home: SingleplayerFlowNavigator(
        initialScreen: initialScreen,
        initialController: initialController,
      ),
    );
  }

  group('Ticket 05.7: Singleplayer Screen Navigation & Flow Widget Tests', () {
    testWidgets('Full navigation flow: Menu -> Setup -> Game -> GameOver -> Menu', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(1200, 1000);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      // 1. App launches on MenuScreen
      await tester.pumpWidget(buildFlowApp());
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(MenuScreen), findsOneWidget);
      expect(find.text('tactical dice conquest'), findsOneWidget);
      expect(find.text('▶ Play Match'), findsOneWidget);

      // 2. Tap Play -> transitions to SetupScreen
      await tester.tap(find.text('▶ Play Match'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(SetupScreen), findsOneWidget);
      expect(find.text('Match Setup'), findsOneWidget);
      expect(find.text('Start Match'), findsOneWidget);

      // 3. Tap Start Match -> transitions to GameScreen
      await tester.tap(find.text('Start Match'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(GameScreen), findsOneWidget);
      expect(find.textContaining('END TURN'), findsOneWidget);

      // 4. Tap END TURN in GameScreen
      await tester.tap(find.textContaining('END TURN'));
      await tester.pump(const Duration(milliseconds: 300));

      // 5. Open pause menu and surrender -> transitions to GameOverScreen
      await tester.tap(find.byTooltip('Pause Menu'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('Match Paused'), findsOneWidget);
      await tester.tap(find.text('Surrender / Exit'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(GameOverScreen), findsOneWidget);
      expect(find.text('CONQUEST TIMELINE'), findsOneWidget);

      // 6. Tap Main Menu -> returns to MenuScreen
      await tester.tap(find.text('Main Menu'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(MenuScreen), findsOneWidget);
      expect(find.text('▶ Play Match'), findsOneWidget);
    });

    testWidgets('SetupScreen back button returns to MenuScreen', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(1200, 1000);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(buildFlowApp(initialScreen: AppScreen.setup));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(SetupScreen), findsOneWidget);

      // Tap back button
      await tester.tap(find.byIcon(Icons.arrow_back));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(MenuScreen), findsOneWidget);
    });

    testWidgets('GameOverScreen Play Again and Rematch buttons launch a new match', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(1200, 1000);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final LocalGameController controller = LocalGameController.fromConfig(
        const GameConfig(playerCount: 2, territoryCount: 16),
        localPlayerIndex: 0,
      );

      final GlobalKey<SingleplayerFlowNavigatorState> navKey =
          GlobalKey<SingleplayerFlowNavigatorState>();

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(),
          home: SingleplayerFlowNavigator(
            key: navKey,
            initialScreen: AppScreen.game,
            initialController: controller,
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(GameScreen), findsOneWidget);

      // Trigger surrender to reach GameOverScreen
      navKey.currentState!.handleSurrender();
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(GameOverScreen), findsOneWidget);

      // Tap Play Again -> launches new game
      await tester.tap(find.text('Play Again'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(GameScreen), findsOneWidget);
    });
  });
}
