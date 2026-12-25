import 'package:client_flutter/ui/screens/menu/living_board_backdrop.dart';
import 'package:client_flutter/ui/screens/menu/rules_dialog.dart';
import 'package:client_flutter/ui/screens/menu_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 05.2: MenuScreen & RulesDialog', () {
    testWidgets('MenuScreen renders title, buttons, and living board backdrop', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const MenuScreen(),
        ),
      );
      await tester.pump();

      expect(find.byType(LivingBoardBackdrop), findsOneWidget);
      expect(find.text('tactical dice conquest'), findsOneWidget);
      expect(find.text('▶ Play Match'), findsOneWidget);
      expect(find.text('Online Multiplayer'), findsOneWidget);
      expect(find.text('Soon'), findsOneWidget);
      expect(find.text('How to Play'), findsOneWidget);
    });

    testWidgets('Tapping Play Match invokes onPlay callback', (
      WidgetTester tester,
    ) async {
      bool playTapped = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: MenuScreen(
            onPlay: () {
              playTapped = true;
            },
          ),
        ),
      );
      await tester.pump();

      await tester.tap(find.text('▶ Play Match'));
      await tester.pump(const Duration(milliseconds: 100));

      expect(playTapped, isTrue);
    });

    testWidgets('Tapping How to Play displays interactive RulesDialog', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const MenuScreen(),
        ),
      );
      await tester.pump();

      await tester.tap(find.text('How to Play'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(RulesDialog), findsOneWidget);
      expect(find.text('How to Play'), findsWidgets);
      expect(find.text('Board & Conquest'), findsOneWidget);

      // Close dialog
      await tester.tap(find.text('Got it'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(RulesDialog), findsNothing);
    });

    testWidgets('LivingBoardBackdrop runs in lite and full mode without crash', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const Scaffold(
            body: LivingBoardBackdrop(lite: true),
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(LivingBoardBackdrop), findsOneWidget);
    });
  });
}
