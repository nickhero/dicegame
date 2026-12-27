import 'dart:convert';

import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/controllers/online_game_controller.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/network/wire_deserializer.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mocktail/mocktail.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class MockHttpClient extends Mock implements http.Client {}

class FakeGameSocket extends Fake implements io.Socket {
  final Map<String, List<dynamic Function(dynamic)>> listeners =
      <String, List<dynamic Function(dynamic)>>{};
  final List<({String event, dynamic data, dynamic ack})> emittedCalls =
      <({String event, dynamic data, dynamic ack})>[];

  @override
  bool connected = true;

  @override
  dynamic Function() on(String event, dynamic Function(dynamic) handler) {
    listeners.putIfAbsent(event, () => <dynamic Function(dynamic)>[]).add(handler);
    return () => listeners[event]?.remove(handler);
  }

  @override
  void emit(String event, [dynamic data]) {
    emittedCalls.add((event: event, data: data, ack: null));
  }

  @override
  void emitWithAck(String event, dynamic data, {Function? ack, bool? binary}) {
    emittedCalls.add((event: event, data: data, ack: ack));
  }

  void emitFromServer(String event, dynamic data) {
    final List<dynamic Function(dynamic)>? handlers = listeners[event];
    if (handlers != null) {
      for (final dynamic Function(dynamic) h in List<dynamic Function(dynamic)>.of(handlers)) {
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
  io.Socket connect() {
    connected = true;
    return this;
  }

  @override
  void dispose() {
    connected = false;
  }
}

Map<String, dynamic> createSampleWireState({
  int currentPlayerIndex = 0,
  int turnNumber = 1,
  String phase = 'selectingAttacker',
  bool gameOver = false,
  int? winner,
  int t0Dice = 3,
  int t0Owner = 0,
  int t1Dice = 2,
  int t1Owner = 1,
}) {
  return <String, dynamic>{
    'territories': <dynamic>[
      <String, dynamic>{
        'id': 0,
        'owner': t0Owner,
        'dice': t0Dice,
        'cells': <dynamic>[
          <int>[10, 10],
          <int>[11, 10],
        ],
        'center': <int>[10, 10],
        'neighborIds': <int>[1],
      },
      <String, dynamic>{
        'id': 1,
        'owner': t1Owner,
        'dice': t1Dice,
        'cells': <dynamic>[
          <int>[20, 20],
          <int>[21, 20],
        ],
        'center': <int>[20, 20],
        'neighborIds': <int>[0],
      },
    ],
    'players': <dynamic>[
      <String, dynamic>{
        'index': 0,
        'name': 'CommanderAlice',
        'color': 0x2196F3,
        'alive': true,
        'isAI': false,
        'reserveDice': 0,
      },
      <String, dynamic>{
        'index': 1,
        'name': 'GeneralBob',
        'color': 0xF44336,
        'alive': !gameOver || winner == 1,
        'isAI': false,
        'reserveDice': 0,
      },
    ],
    'currentPlayerIndex': currentPlayerIndex,
    'turnNumber': turnNumber,
    'phase': phase,
    'gameOver': gameOver,
    if (winner != null) 'winner': winner,
  };
}

void main() {
  setUpAll(() {
    registerFallbackValue(Uri());
  });

  group('Ticket 07.6: Full Online Flow Integration Tests', () {
    late MockHttpClient mockHttp;
    late InMemorySessionStorage storage;
    late AuthClient authClient;
    late FakeGameSocket fakeSocket;
    late GameSocketService gameSocketService;
    late LobbyClient lobbyClient;

    const String serverUrl = 'http://localhost:3001';
    const String testToken = 'mock-jwt-token-commander-alice';

    setUp(() {
      mockHttp = MockHttpClient();
      storage = InMemorySessionStorage();
      authClient = AuthClient(
        serverUrl: serverUrl,
        httpClient: mockHttp,
        storage: storage,
      );

      fakeSocket = FakeGameSocket();
      gameSocketService = GameSocketService(
        token: testToken,
        serverUrl: serverUrl,
        socket: fakeSocket,
      );

      lobbyClient = LobbyClient(
        token: testToken,
        serverUrl: serverUrl,
        httpClient: mockHttp,
        lobbySocket: fakeSocket,
      );
    });

    tearDown(() {
      gameSocketService.dispose();
      lobbyClient.dispose();
    });

    test('Complete E2E Online Flow: Auth -> Lobby -> Room -> Match -> Attacks -> Game Over', () async {
      // -------------------------------------------------------------
      // 1. Auth Flow: Guest login
      // -------------------------------------------------------------
      when(() => mockHttp.post(
            Uri.parse('$serverUrl/api/auth/guest'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{
            'token': testToken,
            'user': <String, dynamic>{
              'id': 'usr_alice_1',
              'name': 'CommanderAlice',
              'isGuest': true,
            },
          }),
          200,
        ),
      );

      final AuthResponse authResult = await authClient.loginAsGuest('CommanderAlice');
      expect(authResult.token, testToken);
      expect(authResult.user.name, 'CommanderAlice');
      expect(authClient.isAuthenticated, isTrue);
      expect(await storage.getToken(), testToken);

      // -------------------------------------------------------------
      // 2. Lobby Flow: Create Game Room & Query Lobby
      // -------------------------------------------------------------
      when(() => mockHttp.post(
            Uri.parse('$serverUrl/api/games'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{
            'id': 'room-war-42',
            'name': "CommanderAlice's Arena",
            'status': 'waiting',
            'inviteCode': 'WAR-42',
            'playerCount': 1,
            'maxPlayers': 2,
            'creatorName': 'CommanderAlice',
            'config': <String, dynamic>{
              'mapShape': 'continent',
              'gridType': 'hex',
              'territoryCount': 24,
              'speed': 'normal',
              'powerUps': true,
              'fogOfWar': false,
              'alliances': false,
            },
          }),
          201,
        ),
      );

      final GameRoomSummary createdRoom = await lobbyClient.createGame(
        const CreateGameRequest(
          name: "CommanderAlice's Arena",
          maxPlayers: 2,
          config: GameSetupSummary(
            territoryCount: 24,
            gridType: 'hex',
            mapShape: 'continent',
          ),
        ),
      );
      expect(createdRoom.id, 'room-war-42');
      expect(createdRoom.inviteCode, 'WAR-42');

      // Query games list
      when(() => mockHttp.get(
            Uri.parse('$serverUrl/api/games'),
            headers: any(named: 'headers'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<Map<String, dynamic>>[
            <String, dynamic>{
              'id': 'room-war-42',
              'name': "CommanderAlice's Arena",
              'status': 'waiting',
              'playerCount': 1,
              'maxPlayers': 2,
            },
          ]),
          200,
        ),
      );

      final List<GameRoomSummary> rooms = await lobbyClient.getGames();
      expect(rooms.length, 1);
      expect(rooms.first.id, 'room-war-42');

      // -------------------------------------------------------------
      // 3. Waiting Room: Join Game, Readiness, Slots, Pre-Match Chat
      // -------------------------------------------------------------
      final Future<SocketAckResult> joinFuture = gameSocketService.joinGame('room-war-42');
      expect(fakeSocket.emittedCalls.any((c) => c.event == 'game:join'), isTrue);
      final joinCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:join');
      joinCall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult joinRes = await joinFuture;
      expect(joinRes.success, isTrue);

      // Collect waiting room events
      final List<PlayerJoinedPayload> playersJoined = <PlayerJoinedPayload>[];
      final List<ReadyStatePayload> readyUpdates = <ReadyStatePayload>[];
      final List<ChatMessagePayload> chatMessages = <ChatMessagePayload>[];

      gameSocketService.playerJoinedStream.listen(playersJoined.add);
      gameSocketService.readyStateStream.listen(readyUpdates.add);
      gameSocketService.chatStream.listen(chatMessages.add);

      // Opponent Bob joins waiting room
      fakeSocket.emitFromServer('game:playerJoined', <String, dynamic>{
        'playerIndex': 1,
        'name': 'GeneralBob',
        'isAI': false,
        'userId': 'usr_bob_2',
      });
      expect(playersJoined.length, 1);
      expect(playersJoined.first.name, 'GeneralBob');
      expect(playersJoined.first.playerIndex, 1);

      // Ready toggle
      final Future<SocketAckResult> readyFuture = gameSocketService.ready();
      final readyCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:ready');
      readyCall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult readyRes = await readyFuture;
      expect(readyRes.success, isTrue);

      // Server broadcasts ready states
      fakeSocket.emitFromServer('game:readyState', <String, dynamic>{
        'userId': 'usr_alice_1',
        'ready': true,
        'readyPlayers': <String>['usr_alice_1', 'usr_bob_2'],
      });
      expect(readyUpdates.length, 1);
      expect(readyUpdates.first.readyPlayers, contains('usr_alice_1'));

      // Pre-match chat
      gameSocketService.sendChat('Ready for battle, Bob!');
      expect(fakeSocket.emittedCalls.any((c) => c.event == 'game:chat'), isTrue);

      fakeSocket.emitFromServer('game:chat', <String, dynamic>{
        'playerIndex': 1,
        'senderName': 'GeneralBob',
        'message': 'May the highest dice roll win!',
        'timestamp': '2026-10-14T22:30:00Z',
      });
      expect(chatMessages.length, 1);
      expect(chatMessages.first.senderName, 'GeneralBob');
      expect(chatMessages.first.message, 'May the highest dice roll win!');

      // -------------------------------------------------------------
      // 4. Start Match & State Deserialization
      // -------------------------------------------------------------
      final Future<SocketAckResult> startFuture = gameSocketService.startGame('room-war-42');
      final startCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:start');
      startCall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult startRes = await startFuture;
      expect(startRes.success, isTrue);

      // Server emits initial game state
      final Map<String, dynamic> rawInitialState = createSampleWireState(
        currentPlayerIndex: 0,
        turnNumber: 1,
      );
      final GameState initialGameState = WireDeserializer.deserializeWireState(rawInitialState);
      expect(initialGameState.territories.length, 2);
      expect(initialGameState.players.length, 2);
      expect(initialGameState.currentPlayerIndex, 0);

      // -------------------------------------------------------------
      // 5. OnlineGameController Execution & Battle Resolution
      // -------------------------------------------------------------
      final OnlineGameController controller = OnlineGameController(
        socketService: gameSocketService,
        initialState: initialGameState,
        localPlayerIndex: 0,
      );

      final List<BattleResult> battleResults = <BattleResult>[];
      final List<BattleEvent> battleEvents = <BattleEvent>[];
      final List<TurnChangedEvent> turnChanges = <TurnChangedEvent>[];
      final List<GameOverEvent> gameOvers = <GameOverEvent>[];
      final List<int> turnTimers = <int>[];
      final List<AllianceProposal> allianceProposals = <AllianceProposal>[];

      controller.battleStream.listen(battleResults.add);
      controller.battleEventStream.listen(battleEvents.add);
      controller.turnChangedStream.listen(turnChanges.add);
      controller.gameOverStream.listen(gameOvers.add);
      controller.turnTimerStream.listen(turnTimers.add);
      controller.allianceProposalStream.listen(allianceProposals.add);

      expect(controller.isHumanTurn, isTrue);
      expect(controller.localPlayerIndex, 0);

      // Alice selects her territory 0
      controller.selectTerritory(0);
      expect(controller.state.selectedTerritoryId, 0);
      expect(controller.state.highlightedTargetIds, <int>{1});

      // Alice initiates attack from 0 to 1
      final attackFuture = controller.executeAttack(0, 1);
      final attackCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:attack');
      expect((attackCall.data as Map)['fromTerritoryId'], 0);
      expect((attackCall.data as Map)['toTerritoryId'], 1);
      attackCall.ack?.call(<String, dynamic>{'success': true});
      final bool attackAck = await attackFuture;
      expect(attackAck, isTrue);

      // Server broadcasts battle outcome
      fakeSocket.emitFromServer('game:battleResult', <String, dynamic>{
        'attackerTerritoryId': 0,
        'defenderTerritoryId': 1,
        'attackerDice': <int>[6, 5, 4],
        'defenderDice': <int>[2, 1],
        'attackerWins': true,
        'attackerPlayerIndex': 0,
        'defenderPlayerIndex': 1,
        'attackerTotal': 15,
        'defenderTotal': 3,
      });

      expect(battleResults.length, 1);
      expect(battleResults.first.attackerWins, isTrue);
      expect(battleResults.first.attackerTotal, 15);
      expect(battleResults.first.defenderTotal, 3);
      expect(battleEvents.length, 1);
      expect(battleEvents.first.attackerPlayerIndex, 0);

      // Server broadcasts updated state: Territory 1 conquered by Alice
      fakeSocket.emitFromServer(
        'game:stateUpdate',
        createSampleWireState(
          currentPlayerIndex: 0,
          turnNumber: 1,
          t0Dice: 2,
          t0Owner: 0,
          t1Dice: 1,
          t1Owner: 0,
        ),
      );

      expect(controller.state.territories[1].ownerIndex, 0);
      expect(controller.state.territories[1].diceCount, 1);

      // -------------------------------------------------------------
      // 6. Turn Timer & Ending Turn
      // -------------------------------------------------------------
      fakeSocket.emitFromServer('game:turnTimer', 20);
      fakeSocket.emitFromServer('game:turnTimer', 15);
      expect(turnTimers, <int>[20, 15]);

      // Alice ends turn
      final endTurnFuture = controller.endTurn();
      final endTurnCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:endTurn');
      endTurnCall.ack?.call(<String, dynamic>{'success': true});
      await expectLater(endTurnFuture, completes);

      // Server confirms turn transition to Bob
      fakeSocket.emitFromServer('game:turnChanged', <String, dynamic>{
        'previousPlayerIndex': 0,
        'nextPlayerIndex': 1,
        'turnNumber': 2,
        'reinforcementDice': 2,
      });

      expect(turnChanges.length, 1);
      expect(turnChanges.first.previousPlayerIndex, 0);
      expect(turnChanges.first.currentPlayerIndex, 1);
      expect(turnChanges.first.bonusDice, 2);

      // Controller state should now reflect that it is no longer Alice's turn
      fakeSocket.emitFromServer(
        'game:stateUpdate',
        createSampleWireState(
          currentPlayerIndex: 1,
          turnNumber: 2,
          t0Dice: 2,
          t0Owner: 0,
          t1Dice: 1,
          t1Owner: 0,
        ),
      );
      expect(controller.isHumanTurn, isFalse);

      // -------------------------------------------------------------
      // 7. Tactical Systems: Alliance Negotiation & Power-Up
      // -------------------------------------------------------------
      // Bob proposes alliance to Alice
      fakeSocket.emitFromServer('game:allianceProposal', <String, dynamic>{
        'proposalId': 'pact-001',
        'fromPlayer': 1,
        'toPlayer': 0,
      });

      expect(allianceProposals.length, 1);
      expect(allianceProposals.first.proposalId, 'pact-001');
      expect(allianceProposals.first.fromPlayer, 1);

      // Alice accepts alliance
      final Future<void> acceptFuture = controller.respondAlliance('pact-001', true);
      final respondCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:respondAlliance');
      expect((respondCall.data as Map)['proposalId'], 'pact-001');
      expect((respondCall.data as Map)['accept'], isTrue);
      respondCall.ack?.call(<String, dynamic>{'success': true});
      await expectLater(acceptFuture, completes);

      // Power-up activation
      final Future<bool> powerUpFuture = controller.usePowerUp(PowerUpType.shield, 0);
      final powerUpCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:usePowerUp');
      expect((powerUpCall.data as Map)['type'], 'shield');
      expect((powerUpCall.data as Map)['targetTerritoryId'], 0);
      powerUpCall.ack?.call(<String, dynamic>{'success': true});
      final bool powerUpAck = await powerUpFuture;
      expect(powerUpAck, isTrue);

      // -------------------------------------------------------------
      // 8. Match Completion (Game Over)
      // -------------------------------------------------------------
      fakeSocket.emitFromServer(
        'game:stateUpdate',
        createSampleWireState(
          phase: 'gameOver',
          gameOver: true,
          winner: 0,
        ),
      );

      expect(gameOvers.length, 1);
      expect(gameOvers.first.winner, 0);
      expect(controller.state.phase, GamePhase.gameOver);

      controller.dispose();
    });

    test('Network Disconnect & Reconnection Flow', () async {
      final List<PlayerConnectionPayload> connectionEvents = <PlayerConnectionPayload>[];
      gameSocketService.connectionEventStream.listen(connectionEvents.add);

      final OnlineGameController controller = OnlineGameController(
        socketService: gameSocketService,
        initialState: WireDeserializer.deserializeWireState(createSampleWireState()),
        localPlayerIndex: 0,
      );

      // 1. Remote player drops connection
      fakeSocket.emitFromServer('game:playerDisconnected', <String, dynamic>{
        'playerIndex': 1,
        'name': 'GeneralBob',
      });
      expect(connectionEvents.length, 1);
      expect(connectionEvents.first.playerIndex, 1);
      expect(connectionEvents.first.connected, isFalse);

      // 2. Client initiates reconnection after network drop
      final Future<SocketAckResult> reconnectFuture = gameSocketService.reconnectGame('room-war-42');
      final reconnectCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:reconnect');
      expect((reconnectCall.data as Map)['gameId'], 'room-war-42');
      reconnectCall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult reconnectRes = await reconnectFuture;
      expect(reconnectRes.success, isTrue);

      // 3. Server sends reconnected notice
      fakeSocket.emitFromServer('game:playerReconnected', <String, dynamic>{
        'playerIndex': 0,
        'name': 'CommanderAlice',
      });
      expect(connectionEvents.length, 2);
      expect(connectionEvents.last.playerIndex, 0);
      expect(connectionEvents.last.connected, isTrue);

      // 4. Server pushes state re-sync
      fakeSocket.emitFromServer(
        'game:stateUpdate',
        createSampleWireState(turnNumber: 5, currentPlayerIndex: 0),
      );
      expect(controller.state.turnNumber, 5);
      expect(controller.isHumanTurn, isTrue);

      controller.dispose();
    });

    test('Waiting Room AI Slot Management', () async {
      // 1. Add AI slot
      final Future<SocketAckResult> addAIFuture = gameSocketService.addAI('room-war-42', 2, 'aggressive');
      final addAICall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:addAI');
      expect((addAICall.data as Map)['gameId'], 'room-war-42');
      expect((addAICall.data as Map)['slotIndex'], 2);
      expect((addAICall.data as Map)['personality'], 'aggressive');
      addAICall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult addAIRes = await addAIFuture;
      expect(addAIRes.success, isTrue);

      // 2. Remove AI slot
      final Future<SocketAckResult> removeAIFuture = gameSocketService.removeAI('room-war-42', 2);
      final removeAICall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:removeAI');
      expect((removeAICall.data as Map)['gameId'], 'room-war-42');
      expect((removeAICall.data as Map)['slotIndex'], 2);
      removeAICall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult removeAIRes = await removeAIFuture;
      expect(removeAIRes.success, isTrue);

      // 3. Swap Slot
      final Future<SocketAckResult> swapSlotFuture = gameSocketService.swapSlot('room-war-42', 3);
      final swapSlotCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:swapSlot');
      expect((swapSlotCall.data as Map)['gameId'], 'room-war-42');
      expect((swapSlotCall.data as Map)['targetSlotIndex'], 3);
      swapSlotCall.ack?.call(<String, dynamic>{'success': true});
      final SocketAckResult swapSlotRes = await swapSlotFuture;
      expect(swapSlotRes.success, isTrue);
    });

    test('Error Handling: Server Error Events and Failed Acknowledgment Messages', () async {
      final List<String> errorList = <String>[];
      final List<String> toastList = <String>[];
      final List<ToastEvent> toastEvents = <ToastEvent>[];

      gameSocketService.errorStream.listen(errorList.add);

      final OnlineGameController controller = OnlineGameController(
        socketService: gameSocketService,
        initialState: WireDeserializer.deserializeWireState(createSampleWireState()),
        localPlayerIndex: 0,
      );

      controller.toastStream.listen(toastList.add);
      controller.toastEventStream.listen(toastEvents.add);

      // 1. Direct server error event
      fakeSocket.emitFromServer('game:error', <String, dynamic>{
        'message': 'Turn timer expired. Automatically passing turn.',
      });
      expect(errorList.length, 1);
      expect(errorList.first, contains('Turn timer expired'));
      expect(toastList.length, 1);
      expect(toastEvents.length, 1);
      expect(toastEvents.first.type, ToastType.warning);

      // 2. Failed attack ack with error message
      final Future<bool> attackFuture = controller.executeAttack(0, 1);
      final attackCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:attack');
      attackCall.ack?.call(<String, dynamic>{
        'success': false,
        'error': <String, dynamic>{
          'code': 'GAME_INVALID_ATTACK',
          'message': 'Target territory is too fortified to attack',
        },
      });

      final bool attackSuccess = await attackFuture;
      expect(attackSuccess, isFalse);
      expect(toastList.last, 'Target territory is too fortified to attack');
      expect(toastEvents.last.message, 'Target territory is too fortified to attack');

      // 3. Failed power-up ack with error message
      final Future<bool> powerUpFuture = controller.usePowerUp(PowerUpType.shield, 0);
      final powerUpCall = fakeSocket.emittedCalls.firstWhere((c) => c.event == 'game:usePowerUp');
      powerUpCall.ack?.call(<String, dynamic>{
        'success': false,
        'error': 'Shield cooldown active',
      });

      final bool powerUpSuccess = await powerUpFuture;
      expect(powerUpSuccess, isFalse);
      expect(toastList.last, 'Shield cooldown active');

      controller.dispose();
    });
  });
}
