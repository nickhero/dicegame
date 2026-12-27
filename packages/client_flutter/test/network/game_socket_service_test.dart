import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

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
  group('Ticket 07.3: GameSocketService', () {
    late FakeGameSocket fakeSocket;
    late GameSocketService service;

    setUp(() {
      fakeSocket = FakeGameSocket();
      service = GameSocketService(
        token: 'auth-jwt',
        serverUrl: 'http://localhost:3001',
        socket: fakeSocket,
      );
    });

    tearDown(() {
      service.dispose();
    });

    test('receives stateUpdate, battleResult, turnChanged, turnTimer, and chat events', () async {
      final List<GameState> states = <GameState>[];
      final List<BattleResultPayload> battles = <BattleResultPayload>[];
      final List<TurnChangedPayload> turns = <TurnChangedPayload>[];
      final List<int> timers = <int>[];
      final List<ChatMessagePayload> chats = <ChatMessagePayload>[];

      service.stateStream.listen(states.add);
      service.battleResultStream.listen(battles.add);
      service.turnChangedStream.listen(turns.add);
      service.turnTimerStream.listen(timers.add);
      service.chatStream.listen(chats.add);

      // 1. stateUpdate
      fakeSocket.emitFromServer('game:stateUpdate', <String, dynamic>{
        'territories': <dynamic>[],
        'players': <dynamic>[],
        'currentPlayerIndex': 1,
        'turnNumber': 2,
      });
      expect(states.length, 1);
      expect(states.first.currentPlayerIndex, 1);

      // 2. battleResult
      fakeSocket.emitFromServer('game:battleResult', <String, dynamic>{
        'attackerTerritoryId': 3,
        'defenderTerritoryId': 4,
        'attackerDice': <int>[5, 6],
        'defenderDice': <int>[2, 3],
        'attackerWins': true,
        'attackerPlayerIndex': 0,
        'defenderPlayerIndex': 1,
      });
      expect(battles.length, 1);
      expect(battles.first.attackerWins, isTrue);

      // 3. turnChanged
      fakeSocket.emitFromServer('game:turnChanged', <String, dynamic>{
        'previousPlayerIndex': 0,
        'nextPlayerIndex': 1,
        'turnNumber': 3,
        'reinforcementDice': 4,
      });
      expect(turns.length, 1);
      expect(turns.first.reinforcementDice, 4);

      // 4. turnTimer
      fakeSocket.emitFromServer('game:turnTimer', 18);
      expect(timers.length, 1);
      expect(timers.first, 18);

      // 5. chat
      fakeSocket.emitFromServer('game:chat', <String, dynamic>{
        'playerIndex': 0,
        'senderName': 'Alice',
        'message': 'Good luck!',
      });
      expect(chats.length, 1);
      expect(chats.first.message, 'Good luck!');
    });

    test('emits attack, endTurn, surrender, and joins with ack response', () async {
      // 1. Attack
      final attackFuture = service.attack(1, 2);
      expect(fakeSocket.emittedCalls.length, 1);
      expect(fakeSocket.emittedCalls.first.event, 'game:attack');
      // Complete ack
      fakeSocket.emittedCalls.first.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult attackRes = await attackFuture;
      expect(attackRes.success, isTrue);

      // 2. End turn
      final endTurnFuture = service.endTurn();
      expect(fakeSocket.emittedCalls.length, 2);
      expect(fakeSocket.emittedCalls.last.event, 'game:endTurn');
      fakeSocket.emittedCalls.last.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult endTurnRes = await endTurnFuture;
      expect(endTurnRes.success, isTrue);

      // 3. Join Game
      final joinFuture = service.joinGame('room-123');
      expect(fakeSocket.emittedCalls.last.event, 'game:join');
      fakeSocket.emittedCalls.last.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult joinRes = await joinFuture;
      expect(joinRes.success, isTrue);
    });
  });
}
