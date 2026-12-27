import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/controllers/online_game_controller.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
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

GameState _createTestState() {
  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 3,
      neighbors: const <int>{1},
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      neighbors: const <int>{0},
    ),
  ];

  final List<Player> players = <Player>[
    Player(id: 0, name: 'Alice', color: 0x2196F3, isAI: false),
    Player(id: 1, name: 'Bob', color: 0xF44336, isAI: false),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    seed: 42,
  );
}

void main() {
  group('Ticket 07.4: OnlineGameController', () {
    late FakeGameSocket fakeSocket;
    late GameSocketService socketService;
    late OnlineGameController controller;

    setUp(() {
      fakeSocket = FakeGameSocket();
      socketService = GameSocketService(
        token: 'auth-jwt',
        serverUrl: 'http://localhost:3001',
        socket: fakeSocket,
      );
      controller = OnlineGameController(
        socketService: socketService,
        initialState: _createTestState(),
        localPlayerIndex: 0,
      );
    });

    tearDown(() {
      controller.dispose();
      socketService.dispose();
    });

    test('isOnline is true and matches initial state', () {
      expect(controller.isOnline, isTrue);
      expect(controller.localPlayerIndex, 0);
      expect(controller.isHumanTurn, isTrue);
      expect(controller.state.territories.length, 2);
    });

    test('territory selection highlights enemy neighbors and clicking target triggers attack', () async {
      // Alice is player 0 and controls territory 0 (3 dice), territory 1 is owned by Bob (player 1)
      expect(controller.state.selectedTerritoryId, isNull);

      // Select territory 0
      controller.selectTerritory(0);
      expect(controller.state.selectedTerritoryId, 0);
      expect(controller.state.highlightedTargetIds, <int>{1});

      // Tap target territory 1 -> triggers attack intent
      final attackFuture = controller.executeAttack(0, 1);
      expect(fakeSocket.emittedCalls.length, 1);
      expect(fakeSocket.emittedCalls.first.event, 'game:attack');

      // Complete ack
      fakeSocket.emittedCalls.first.ack?.call(<String, dynamic>{'success': true});
      final bool result = await attackFuture;
      expect(result, isTrue);
    });

    test('server stateUpdate updates controller stateListenable', () {
      final List<GameState> states = <GameState>[];
      controller.stateListenable.addListener(() {
        states.add(controller.state);
      });

      fakeSocket.emitFromServer('game:stateUpdate', <String, dynamic>{
        'territories': <dynamic>[
          <String, dynamic>{'id': 0, 'owner': 0, 'dice': 1, 'cells': <dynamic>[], 'center': <dynamic>[0, 0], 'neighborIds': <dynamic>[1]},
          <String, dynamic>{'id': 1, 'owner': 0, 'dice': 2, 'cells': <dynamic>[], 'center': <dynamic>[0, 0], 'neighborIds': <dynamic>[0]},
        ],
        'players': <dynamic>[
          <String, dynamic>{'index': 0, 'name': 'Alice', 'color': 0x2196F3, 'alive': true, 'isAI': false, 'reserveDice': 0},
          <String, dynamic>{'index': 1, 'name': 'Bob', 'color': 0xF44336, 'alive': false, 'isAI': false, 'reserveDice': 0},
        ],
        'currentPlayerIndex': 0,
        'turnNumber': 1,
        'phase': 'gameOver',
        'gameOver': true,
        'winner': 0,
      });

      expect(states.length, 1);
      expect(controller.state.phase, GamePhase.gameOver);
      expect(controller.state.winner, 0);
    });

    test('server battleResult emits to battleStream and battleEventStream', () async {
      final List<BattleResult> battles = <BattleResult>[];
      final List<BattleEvent> events = <BattleEvent>[];

      controller.battleStream.listen(battles.add);
      controller.battleEventStream.listen(events.add);

      fakeSocket.emitFromServer('game:battleResult', <String, dynamic>{
        'attackerTerritoryId': 0,
        'defenderTerritoryId': 1,
        'attackerDice': <int>[4, 5, 6],
        'defenderDice': <int>[1, 2],
        'attackerWins': true,
        'attackerPlayerIndex': 0,
        'defenderPlayerIndex': 1,
      });

      expect(battles.length, 1);
      expect(battles.first.attackerWins, isTrue);
      expect(events.length, 1);
      expect(events.first.attackerTotal, 15);
      expect(events.first.defenderTotal, 3);
    });

    test('endTurn and surrender emit socket events', () async {
      final endTurnFuture = controller.endTurn();
      expect(fakeSocket.emittedCalls.last.event, 'game:endTurn');
      fakeSocket.emittedCalls.last.ack?.call(<String, dynamic>{'success': true});
      await expectLater(endTurnFuture, completes);

      final surrenderFuture = controller.surrender();
      expect(fakeSocket.emittedCalls.last.event, 'game:surrender');
      fakeSocket.emittedCalls.last.ack?.call(<String, dynamic>{'success': true});
      await expectLater(surrenderFuture, completes);
    });
  });
}
