import 'dart:async';
import 'dart:convert';
import 'package:client_flutter/network/lobby_client.dart';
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

  group('Ticket 07.2: LobbyClient (REST + Real-Time Socket)', () {
    late MockHttpClient mockHttp;
    late FakeSocket fakeSocket;
    late LobbyClient client;
    const String token = 'test-jwt-token-123';

    setUp(() {
      mockHttp = MockHttpClient();
      fakeSocket = FakeSocket();
      client = LobbyClient(
        token: token,
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        lobbySocket: fakeSocket,
      );
    });

    tearDown(() {
      client.dispose();
    });

    test('getGames fetches games and attaches Authorization header', () async {
      final List<Map<String, dynamic>> mockGames = <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'game-1',
          'name': "Alice's Room",
          'creatorName': 'Alice',
          'status': 'waiting',
          'playerCount': 1,
          'maxPlayers': 4,
          'hasPassword': false,
          'config': <String, dynamic>{
            'mapShape': 'rectangle',
            'gridType': 'hex',
            'territoryCount': 28,
            'speed': 'normal',
            'powerUps': true,
            'fogOfWar': false,
            'alliances': false,
          },
          'createdAt': '2026-10-13T12:00:00Z',
        },
      ];

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((Invocation invocation) async {
        final Map<String, String>? headers =
            invocation.namedArguments[#headers] as Map<String, String>?;
        expect(headers?['Authorization'], 'Bearer $token');
        return http.Response(jsonEncode(mockGames), 200);
      });

      final List<GameRoomSummary> games = await client.getGames();

      expect(games.length, 1);
      expect(games.first.id, 'game-1');
      expect(games.first.name, "Alice's Room");
      expect(games.first.creatorName, 'Alice');
      expect(games.first.maxPlayers, 4);
      expect(games.first.config.gridType, 'hex');
    });

    test('getGames throws AuthExpiredException on 401 response', () async {
      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response('Unauthorized', 401));

      expect(() => client.getGames(), throwsA(isA<AuthExpiredException>()));
    });

    test('getGame fetches single game details', () async {
      final Map<String, dynamic> mockGame = <String, dynamic>{
        'id': 'game-single-42',
        'name': 'Duel Stage',
        'playerCount': 2,
        'maxPlayers': 2,
        'status': 'waiting',
      };

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games/game-single-42'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(jsonEncode(mockGame), 200));

      final GameRoomSummary game = await client.getGame('game-single-42');
      expect(game.id, 'game-single-42');
      expect(game.name, 'Duel Stage');
    });

    test('createGame posts configuration payload and returns created game', () async {
      const CreateGameRequest req = CreateGameRequest(
        name: 'Grand Arena',
        maxPlayers: 4,
        config: GameSetupSummary(
          territoryCount: 44,
          gridType: 'hex',
          mapShape: 'continent',
        ),
      );

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer((Invocation invocation) async {
        final String bodyStr = invocation.namedArguments[#body] as String;
        final dynamic body = jsonDecode(bodyStr);
        expect(body['name'], 'Grand Arena');
        expect(body['maxPlayers'], 4);
        expect(body['config']['territoryCount'], 44);

        return http.Response(
          jsonEncode(<String, dynamic>{
            'id': 'new-game-77',
            'name': 'Grand Arena',
            'status': 'waiting',
            'inviteCode': 'GA-77',
            'playerCount': 1,
            'maxPlayers': 4,
          }),
          201,
        );
      });

      final GameRoomSummary created = await client.createGame(req);
      expect(created.id, 'new-game-77');
      expect(created.inviteCode, 'GA-77');
    });

    test('joinGame, leaveGame, and startGame execute successfully', () async {
      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games/game-1/join'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer((_) async => http.Response('{}', 200));

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games/game-1/leave'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response('{}', 200));

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/games/game-1/start'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response('{}', 200));

      await expectLater(client.joinGame('game-1', password: 'secret'), completes);
      await expectLater(client.leaveGame('game-1'), completes);
      await expectLater(client.startGame('game-1'), completes);
    });

    test('resolveInvite returns GameRoomSummary or null if not found', () async {
      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games/invite/CODE-OK'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response(
            jsonEncode(<String, dynamic>{'id': 'room-from-code', 'name': 'Private Match'}),
            200,
          ));

      when(() => mockHttp.get(
            Uri.parse('http://localhost:3001/api/games/invite/CODE-BAD'),
            headers: any(named: 'headers'),
          )).thenAnswer((_) async => http.Response('Not Found', 404));

      final GameRoomSummary? found = await client.resolveInvite('CODE-OK');
      expect(found?.id, 'room-from-code');

      final GameRoomSummary? notFound = await client.resolveInvite('CODE-BAD');
      expect(notFound, isNull);
    });

    test('real-time socket sync: handles lobby:gameList, gameCreated, gameUpdated, gameRemoved, playerCount', () async {
      final List<List<GameRoomSummary>> emissions = <List<GameRoomSummary>>[];
      final StreamSubscription<List<GameRoomSummary>> sub = client.gameListStream.listen(emissions.add);

      // 1. Initial full sync
      fakeSocket.emitFromServer('lobby:gameList', <dynamic>[
        <String, dynamic>{'id': 'g1', 'name': 'Room 1', 'playerCount': 1},
        <String, dynamic>{'id': 'g2', 'name': 'Room 2', 'playerCount': 2},
      ]);

      expect(client.games.length, 2);
      expect(client.games.map((GameRoomSummary g) => g.id).toList(), <String>['g1', 'g2']);

      // 2. Incremental game created
      fakeSocket.emitFromServer('lobby:gameCreated', <String, dynamic>{
        'id': 'g3',
        'name': 'Room 3',
        'playerCount': 1,
      });

      expect(client.games.length, 3);
      expect(client.games.last.id, 'g3');

      // 3. Player count update on g1
      fakeSocket.emitFromServer('lobby:playerCount', <String, dynamic>{
        'gameId': 'g1',
        'count': 3,
      });

      expect(client.games.firstWhere((GameRoomSummary g) => g.id == 'g1').playerCount, 3);

      // 4. Full room update
      fakeSocket.emitFromServer('lobby:gameUpdated', <String, dynamic>{
        'id': 'g2',
        'name': 'Room 2 (Updated)',
        'playerCount': 4,
        'status': 'started',
      });

      expect(client.games.firstWhere((GameRoomSummary g) => g.id == 'g2').status, 'started');
      expect(client.games.firstWhere((GameRoomSummary g) => g.id == 'g2').name, 'Room 2 (Updated)');

      // 5. Room removed (started or canceled)
      fakeSocket.emitFromServer('lobby:gameRemoved', 'g2');

      expect(client.games.length, 2);
      expect(client.games.any((GameRoomSummary g) => g.id == 'g2'), isFalse);

      expect(emissions.length, 5);
      await sub.cancel();
    });
  });
}
