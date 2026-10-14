import 'dart:convert';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/ui/screens/multiplayer/lobby_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mocktail/mocktail.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class MockHttpClient extends Mock implements http.Client {}

class FakeSocket extends Fake implements io.Socket {
  final Map<String, List<dynamic Function(dynamic)>> listeners = <String, List<dynamic Function(dynamic)>>{};

  @override
  bool connected = true;

  @override
  dynamic Function() on(String event, dynamic Function(dynamic) handler) {
    listeners.putIfAbsent(event, () => <dynamic Function(dynamic)>[]).add(handler);
    return () => listeners[event]?.remove(handler);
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
  setUpAll(() {
    registerFallbackValue(Uri());
  });

  group('Ticket 07.5: LobbyScreen Widget Tests', () {
    late MockHttpClient mockHttp;
    late FakeSocket fakeSocket;
    late InMemorySessionStorage storage;
    late AuthClient authClient;
    late LobbyClient lobbyClient;

    setUp(() async {
      mockHttp = MockHttpClient();
      fakeSocket = FakeSocket();
      storage = InMemorySessionStorage();
      await storage.setToken('mock-token-xyz');
      await storage.setUser(
        const AuthUser(id: 'u1', name: 'Commander Bob', isGuest: false),
      );

      authClient = AuthClient(
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        storage: storage,
      );
      await authClient.restoreSession();

      lobbyClient = LobbyClient(
        token: 'mock-token-xyz',
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        lobbySocket: fakeSocket,
      );
    });

    Widget buildScreen({
      ValueChanged<GameRoomSummary>? onJoinRoom,
      VoidCallback? onLogout,
      VoidCallback? onBack,
    }) {
      return MaterialApp(
        theme: buildAppTheme(),
        home: LobbyScreen(
          authClient: authClient,
          lobbyClient: lobbyClient,
          onJoinRoom: onJoinRoom,
          onLogout: onLogout,
          onBack: onBack,
        ),
      );
    }

    testWidgets('renders user name and room list', (WidgetTester tester) async {
      final List<Map<String, dynamic>> mockRooms = <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'room-1',
          'name': 'Titan Battle',
          'creatorName': 'Alice',
          'playerCount': 2,
          'maxPlayers': 4,
          'status': 'waiting',
          'config': <String, dynamic>{
            'mapShape': 'rectangle',
            'territoryCount': 28,
          },
        },
        <String, dynamic>{
          'id': 'room-2',
          'name': 'Island Clash',
          'creatorName': 'Charlie',
          'playerCount': 4,
          'maxPlayers': 4,
          'status': 'active',
          'config': <String, dynamic>{
            'mapShape': 'island',
            'territoryCount': 40,
          },
        },
      ];

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(mockRooms), 200));

      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('GAME LOBBY'), findsOneWidget);
      expect(find.textContaining('Commander Bob'), findsOneWidget);
      expect(find.text('Titan Battle'), findsOneWidget);
      expect(find.text('Host: Alice'), findsOneWidget);
      expect(find.text('2/4'), findsOneWidget);
      expect(find.text('WAITING'), findsOneWidget);
      expect(find.text('Island Clash'), findsOneWidget);
      expect(find.text('IN GAME'), findsOneWidget);
    });

    testWidgets('displays empty state when no games are available', (WidgetTester tester) async {
      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(<dynamic>[]), 200));

      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('No matches available — create one!'), findsOneWidget);
      expect(find.text('+ Create Match Room'), findsOneWidget);
    });

    testWidgets('calls onJoinRoom when Join button tapped', (WidgetTester tester) async {
      final List<Map<String, dynamic>> mockRooms = <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'room-join-123',
          'name': 'Frontline',
          'creatorName': 'Host Dave',
          'playerCount': 1,
          'maxPlayers': 4,
          'status': 'waiting',
          'config': <String, dynamic>{'mapShape': 'rectangle', 'territoryCount': 28},
        },
      ];

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(mockRooms), 200));

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games/room-join-123/join'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer((_) async => http.Response(jsonEncode(<String, dynamic>{'success': true}), 200));

      GameRoomSummary? joinedRoom;
      await tester.pumpWidget(buildScreen(onJoinRoom: (GameRoomSummary r) => joinedRoom = r));
      await tester.pump(const Duration(milliseconds: 200));

      await tester.tap(find.byKey(const Key('join_room_room-join-123')));
      await tester.pump(const Duration(milliseconds: 200));

      expect(joinedRoom, isNotNull);
      expect(joinedRoom!.id, 'room-join-123');
      expect(joinedRoom!.name, 'Frontline');
    });

    testWidgets('opens Create Room dialog and submits new match', (WidgetTester tester) async {
      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(<dynamic>[]), 200));

      final Map<String, dynamic> createdRoomJson = <String, dynamic>{
        'id': 'new-created-room',
        'name': 'Custom Match',
        'creatorName': 'Commander Bob',
        'playerCount': 1,
        'maxPlayers': 4,
        'status': 'waiting',
      };

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer((_) async => http.Response(jsonEncode(createdRoomJson), 200));

      GameRoomSummary? createdRoom;
      await tester.pumpWidget(buildScreen(onJoinRoom: (GameRoomSummary r) => createdRoom = r));
      await tester.pump(const Duration(milliseconds: 200));

      await tester.tap(find.byKey(const Key('lobby_create_btn')));
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Create Match Room'), findsOneWidget);
      await tester.enterText(find.byKey(const Key('create_room_name')), 'Custom Match');
      await tester.tap(find.byKey(const Key('create_room_submit_btn')));
      await tester.pump(const Duration(milliseconds: 200));

      expect(createdRoom, isNotNull);
      expect(createdRoom!.id, 'new-created-room');
    });

    testWidgets('joins room using invite code dialog', (WidgetTester tester) async {
      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(<dynamic>[]), 200));

      final Map<String, dynamic> resolvedRoomJson = <String, dynamic>{
        'id': 'invite-room-99',
        'name': 'Secret Room',
        'creatorName': 'Cipher',
        'playerCount': 1,
        'maxPlayers': 2,
        'status': 'waiting',
      };

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games/invite/DW-777'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(resolvedRoomJson), 200));

      GameRoomSummary? joinedRoom;
      await tester.pumpWidget(buildScreen(onJoinRoom: (GameRoomSummary r) => joinedRoom = r));
      await tester.pump(const Duration(milliseconds: 200));

      await tester.tap(find.byKey(const Key('lobby_invite_code_btn')));
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Join with Invite Code'), findsOneWidget);
      await tester.enterText(find.byKey(const Key('invite_code_input')), 'DW-777');
      await tester.tap(find.byKey(const Key('invite_code_submit')));
      await tester.pump(const Duration(milliseconds: 200));

      expect(joinedRoom, isNotNull);
      expect(joinedRoom!.id, 'invite-room-99');
      expect(joinedRoom!.name, 'Secret Room');
    });
  });
}
