import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/ui/screens/hud/in_game_chat_sheet.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 07.5: InGameChatSheet & InGameChatTrigger Widget Tests', () {
    testWidgets('InGameChatTrigger renders badge when unreadCount > 0 and handles tap', (WidgetTester tester) async {
      bool tapped = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(),
          home: Scaffold(
            body: InGameChatTrigger(
              unreadCount: 3,
              onPressed: () => tapped = true,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Chat'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);

      await tester.tap(find.text('Chat'));
      expect(tapped, isTrue);
    });

    testWidgets('InGameChatSheet displays messages and submits new message', (WidgetTester tester) async {
      final List<ChatMessagePayload> messages = <ChatMessagePayload>[
        const ChatMessagePayload(
          playerIndex: 0,
          senderName: 'Player 1',
          message: 'Attacking territory 4',
          timestamp: '2026-10-14T12:00:00Z',
        ),
        const ChatMessagePayload(
          playerIndex: 1,
          senderName: 'Player 2',
          message: 'I have defense dice ready!',
          timestamp: '2026-10-14T12:00:15Z',
        ),
      ];

      String? sentText;
      bool closed = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: buildAppTheme(),
          home: Scaffold(
            body: InGameChatSheet(
              messages: messages,
              onSendMessage: (String text) => sentText = text,
              onClose: () => closed = true,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Match Chat'), findsOneWidget);
      expect(
        find.byWidgetPredicate((Widget w) =>
            w is RichText && w.text.toPlainText().contains('Player 1: Attacking territory 4')),
        findsOneWidget,
      );
      expect(
        find.byWidgetPredicate((Widget w) =>
            w is RichText && w.text.toPlainText().contains('Player 2: I have defense dice ready!')),
        findsOneWidget,
      );

      // Enter text and send
      await tester.enterText(find.byKey(const Key('in_game_chat_input')), 'Good battle!');
      await tester.tap(find.byKey(const Key('in_game_chat_send_btn')));
      await tester.pump();

      expect(sentText, 'Good battle!');

      // Close button
      await tester.tap(find.byTooltip('Close Chat'));
      expect(closed, isTrue);
    });
  });
}
