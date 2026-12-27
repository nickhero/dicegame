import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/ui/screens/multiplayer/waiting_room_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mocktail/mocktail.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class MockHttpClient extends Mock implements http.Client {}

class FakeGameSocket extends Fake implements io.Socket {
  final Map<String, List<dynamic Function(dynamic)>> listeners = <String, List<dynamic Function(dynamic)>>{};
  final List<({String event, dynamic data, dynamic ack})> emittedCalls = <({String event, dynamic data, dynamic ack})>[];

  @override
  bool connected = true;

  @override
  dynamic Function() on(String event, dynamic Function(dynamic) handler) {
    listeners.putIfAbsent(event, () => <dynamic Function(dynamic)>[]).add(handler);
    return () => listeners[event]?.remove(handler);
  }

  @override
  void emitWithAck(String event, dynamic data, {Function? ack, bool? binary}) {
    emittedCalls.add((event: event, data: data, ack: ack));
    if (ack != null) {
      if (event == 'game:join') {
        ack(<String, dynamic>{
          'success': true,
          'data': <String, dynamic>{
            'maxPlayers': 4,
            'players': <dynamic>[
              <String, dynamic>{
                'index': 0,
                'name': 'Commander Alice',
                'isAI': false,
                'ready': true,
                'userId': 'usr_alice',
              },
            ],
          },
        });
      } else {
        ack(<String, dynamic>{'success': true});
      }
    }
  }

  @override
  void emit(String event, [dynamic data]) {
    emittedCalls.add((event: event, data: data, ack: null));
  }

  void emitFromServer(String event, dynamic data) {
    final List<dynamic Function(dynamic)>? handlers = listeners[event];
    if (handlers != null) {
      for (final dynamic Function(dynamic) h in handlers) {
        h(data);
      }
    }
  }

  @override
  io.Socket disconnect() {
    connected = false;
    return this;
  }

  @override
  void dispose() {
    connected = false;
  }
}

void main() {
  group('Ticket 07.5: WaitingRoomScreen Widget Tests', () {
    late MockHttpClient mockHttp;
    late FakeGameSocket fakeSocket;
    late InMemorySessionStorage storage;
    late AuthClient authClient;
    late LobbyClient lobbyClient;
    late GameSocketService socketService;

    setUp(() async {
      mockHttp = MockHttpClient();
      fakeSocket = FakeGameSocket();
      storage = InMemorySessionStorage();
      await storage.setToken('alice-token');
      await storage.setUser(const AuthUser(id: 'usr_alice', name: 'Commander Alice', isGuest: false));

      authClient = AuthClient(
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        storage: storage,
      );
      await authClient.restoreSession();

      lobbyClient = LobbyClient(
        token: 'alice-token',
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
      );

      socketService = GameSocketService(
        token: 'alice-token',
        serverUrl: 'http://localhost:3001',
        socket: fakeSocket,
      );
    });

    Widget buildScreen({
      GameRoomSummary? initialRoom,
      VoidCallback? onLeave,
      ValueChanged<GameState>? onGameStarted,
    }) {
      return MaterialApp(
        theme: buildAppTheme(),
        home: WaitingRoomScreen(
          gameId: 'game-room-1',
          authClient: authClient,
          lobbyClient: lobbyClient,
          socketService: socketService,
          initialRoom: initialRoom ??
              const GameRoomSummary(
                id: 'game-room-1',
                name: 'Warzone Alpha',
                creatorName: 'Commander Alice',
                maxPlayers: 4,
              ),
          onLeave: onLeave,
          onGameStarted: onGameStarted,
        ),
      );
    }

    testWidgets('renders player slots, host controls, and chat panel', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Warzone Alpha'), findsOneWidget);
      expect(find.text('Commander Alice'), findsOneWidget);
      expect(find.text(' (You)'), findsOneWidget);
      expect(find.text('READY'), findsOneWidget);
      expect(find.text('Open Slot'), findsNWidgets(3));
      expect(find.text('Room Chat'), findsOneWidget);
      expect(find.byKey(const Key('start_match_btn')), findsOneWidget);
    });

    testWidgets('toggles ready button', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      // Alice starts ready
      expect(find.text('Not Ready'), findsOneWidget);

      await tester.tap(find.byKey(const Key('ready_toggle_btn')));
      await tester.pump(const Duration(milliseconds: 100));

      expect(fakeSocket.emittedCalls.any((call) => call.event == 'game:ready'), isTrue);
    });

    testWidgets('adds AI player to open slot', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      // Tap + Add AI on slot 1
      await tester.tap(find.byKey(const Key('add_ai_btn_1')));
      await tester.pump(const Duration(milliseconds: 100));

      expect(
        fakeSocket.emittedCalls.any((call) =>
            call.event == 'game:addAI' &&
            call.data is Map &&
            (call.data as Map)['slotIndex'] == 1),
        isTrue,
      );
    });

    testWidgets('displays incoming chat and sends new chat message', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      // Simulate incoming chat message
      fakeSocket.emitFromServer('game:chat', <String, dynamic>{
        'playerIndex': 1,
        'senderName': 'Bob',
        'message': 'Good luck commander!',
        'timestamp': DateTime.now().toIso8601String(),
      });
      await tester.pump(const Duration(milliseconds: 100));

      expect(
        find.byWidgetPredicate((Widget w) =>
            w is RichText && w.text.toPlainText().contains('Bob: Good luck commander!')),
        findsOneWidget,
      );

      // Send local chat
      await tester.enterText(find.byKey(const Key('waiting_room_chat_input')), 'Ready to battle!');
      await tester.tap(find.byKey(const Key('waiting_room_chat_send')));
      await tester.pump(const Duration(milliseconds: 100));

      expect(
        fakeSocket.emittedCalls.any((call) =>
            call.event == 'game:chat' &&
            call.data is Map &&
            (call.data as Map)['message'] == 'Ready to battle!'),
        isTrue,
      );
    });

    testWidgets('calls onLeave when leave button tapped', (WidgetTester tester) async {
      bool leaveCalled = false;
      await tester.pumpWidget(buildScreen(onLeave: () => leaveCalled = true));
      await tester.pump(const Duration(milliseconds: 200));

      await tester.tap(find.byKey(const Key('waiting_room_leave_btn')));
      await tester.pump(const Duration(milliseconds: 100));

      expect(leaveCalled, isTrue);
      expect(fakeSocket.emittedCalls.any((call) => call.event == 'game:leave'), isTrue);
    });
  });
}
