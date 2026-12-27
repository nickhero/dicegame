import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:client_flutter/ui/widgets/game_card.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:client_flutter/ui/widgets/segmented_pill.dart';
import 'package:client_flutter/ui/widgets/stat_pill.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 05.1: Tactile UI Components', () {
    testWidgets('TactileButton renders and triggers onPressed callback on tap', (
      WidgetTester tester,
    ) async {
      bool tapped = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(),
          home: Scaffold(
            body: Center(
              child: TactileButton(
                label: 'ATTACK',
                variant: ButtonVariant.primary,
                onPressed: () {
                  tapped = true;
                },
              ),
            ),
          ),
        ),
      );

      expect(find.text('ATTACK'), findsOneWidget);
      await tester.tap(find.text('ATTACK'));
      await tester.pumpAndSettle();

      expect(tapped, isTrue);
    });

    testWidgets('GlassPanel renders on full and lite tiers without error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.full),
          home: const Scaffold(
            body: GlassPanel(
              child: Text('Frosted'),
            ),
          ),
        ),
      );

      expect(find.text('Frosted'), findsOneWidget);

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(tier: GraphicsTier.lite),
          home: const Scaffold(
            body: GlassPanel(
              child: Text('Opaque Lite'),
            ),
          ),
        ),
      );

      expect(find.text('Opaque Lite'), findsOneWidget);
    });

    testWidgets('GameCard renders children cleanly', (WidgetTester tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: GameCard(
              child: Text('Card Content'),
            ),
          ),
        ),
      );

      expect(find.text('Card Content'), findsOneWidget);
    });

    testWidgets('StatPill renders label, value and updates', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: StatPill(
              label: 'DICE',
              value: '42',
            ),
          ),
        ),
      );

      expect(find.text('DICE'), findsOneWidget);
      expect(find.text('42'), findsOneWidget);
    });

    testWidgets('SegmentedPill renders options and handles selection change', (
      WidgetTester tester,
    ) async {
      String selected = 'Hex';

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (BuildContext context, StateSetter setState) {
                return SegmentedPill<String>(
                  options: const <String>['Square', 'Hex'],
                  selected: selected,
                  onChanged: (String val) {
                    setState(() {
                      selected = val;
                    });
                  },
                );
              },
            ),
          ),
        ),
      );

      expect(find.text('Square'), findsOneWidget);
      expect(find.text('Hex'), findsOneWidget);

      await tester.tap(find.text('Square'));
      await tester.pumpAndSettle();

      expect(selected, 'Square');
    });

    testWidgets('PlayerSigilAvatar renders player sigil', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: PlayerSigilAvatar(
              playerIndex: 0,
              isActive: true,
            ),
          ),
        ),
      );

      expect(find.text('◆'), findsOneWidget);
    });
  });
}
