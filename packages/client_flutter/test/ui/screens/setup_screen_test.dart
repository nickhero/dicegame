import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/ui/screens/setup/map_preview_3d.dart';
import 'package:client_flutter/ui/screens/setup/player_slot_card.dart';
import 'package:client_flutter/ui/screens/setup_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  setUp(() {
    TestWidgetsFlutterBinding.ensureInitialized();
  });

  group('Ticket 05.3: Match Setup Screen & Configurator', () {
    setUp(() {
      final TestFlutterView view =
          TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
      view.physicalSize = const Size(1280, 800);
      view.devicePixelRatio = 1.0;
    });

    tearDown(() {
      final TestFlutterView view =
          TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
      view.resetPhysicalSize();
      view.resetDevicePixelRatio();
    });

    testWidgets('SetupScreen renders preview and initial 4 player slots', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const SetupScreen(),
        ),
      );
      await tester.pump();

      expect(find.byType(MapPreview3D), findsOneWidget);
      expect(find.byType(PlayerSlotCard), findsNWidgets(4));
      expect(find.text('PLAYERS (4/6)'), findsOneWidget);
      expect(find.text('Start Match'), findsOneWidget);
    });

    testWidgets('Adding and removing player slots respects bounds 2..6', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const SetupScreen(),
        ),
      );
      await tester.pump();

      // Add 5th player
      await tester.tap(find.text('+ Add Player'));
      await tester.pump();
      expect(find.byType(PlayerSlotCard), findsNWidgets(5));

      // Add 6th player
      await tester.tap(find.text('+ Add Player'));
      await tester.pump();
      expect(find.byType(PlayerSlotCard), findsNWidgets(6));

      // Cannot add 7th (+ Add Player button disappears or does nothing)
      expect(find.text('+ Add Player'), findsNothing);

      // Remove slot
      final Finder removeButtons = find.byTooltip('Remove Slot');
      expect(removeButtons, findsWidgets);
      await tester.tap(removeButtons.first);
      await tester.pump();
      expect(find.byType(PlayerSlotCard), findsNWidgets(5));
    });

    testWidgets('Tapping Start Match passes GameConfig to callback', (
      WidgetTester tester,
    ) async {
      GameConfig? capturedConfig;
      int? capturedSeed;

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: SetupScreen(
            onStartMatch: (GameConfig cfg, int s) {
              capturedConfig = cfg;
              capturedSeed = s;
            },
          ),
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Start Match'));
      await tester.pump();

      expect(capturedConfig, isNotNull);
      expect(capturedConfig!.playerCount, 4);
      expect(capturedSeed, isNotNull);
    });

    testWidgets('Re-roll button changes seed in preview', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const SetupScreen(initialSeed: 12345),
        ),
      );
      await tester.pump();

      expect(find.text('Seed: #12345'), findsOneWidget);

      await tester.tap(find.text('Re-roll'));
      await tester.pump();

      expect(find.text('Seed: #12345'), findsNothing);
    });

    testWidgets('Changing grid type updates configurator', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const SetupScreen(),
        ),
      );
      await tester.pump();

      expect(find.text('Square'), findsOneWidget);
      await tester.ensureVisible(find.text('Square'));
      await tester.tap(find.text('Square'));
      await tester.pump();

      expect(find.textContaining('SQUARE'), findsWidgets);
    });
  });
}
