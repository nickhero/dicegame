import 'dart:async';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/wire_deserializer.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

/// Result received in acknowledgment callback from the server.
class SocketAckResult {
  const SocketAckResult({
    required this.success,
    this.data,
    this.errorMessage,
  });

  factory SocketAckResult.fromRaw(dynamic raw) {
    if (raw is Map<String, dynamic>) {
      final bool success = raw['success'] as bool? ?? true;
      final dynamic data = raw['data'];
      String? error;
      if (raw['error'] is Map<String, dynamic>) {
        error = (raw['error'] as Map<String, dynamic>)['message'] as String?;
      } else if (raw['error'] is String) {
        error = raw['error'] as String;
      }
      return SocketAckResult(success: success, data: data, errorMessage: error);
    }
    return const SocketAckResult(success: true);
  }

  final bool success;
  final dynamic data;
  final String? errorMessage;
}

/// Battle result broadcast payload.
class BattleResultPayload {
  const BattleResultPayload({
    required this.attackerTerritoryId,
    required this.defenderTerritoryId,
    required this.attackerDice,
    required this.defenderDice,
    required this.attackerWins,
    required this.attackerPlayerIndex,
    required this.defenderPlayerIndex,
    this.attackerTotal,
    this.defenderTotal,
  });

  factory BattleResultPayload.fromJson(Map<String, dynamic> json) {
    final List<dynamic> aDice = (json['attackerDice'] as List<dynamic>?) ?? <dynamic>[];
    final List<dynamic> dDice = (json['defenderDice'] as List<dynamic>?) ?? <dynamic>[];

    return BattleResultPayload(
      attackerTerritoryId: (json['attackerTerritoryId'] as num).toInt(),
      defenderTerritoryId: (json['defenderTerritoryId'] as num).toInt(),
      attackerDice: aDice.map((dynamic d) => (d as num).toInt()).toList(),
      defenderDice: dDice.map((dynamic d) => (d as num).toInt()).toList(),
      attackerWins: json['attackerWins'] as bool? ?? false,
      attackerPlayerIndex: (json['attackerPlayerIndex'] as num?)?.toInt() ?? 0,
      defenderPlayerIndex: (json['defenderPlayerIndex'] as num?)?.toInt() ?? 1,
      attackerTotal: (json['attackerTotal'] as num?)?.toInt(),
      defenderTotal: (json['defenderTotal'] as num?)?.toInt(),
    );
  }

  final int attackerTerritoryId;
  final int defenderTerritoryId;
  final List<int> attackerDice;
  final List<int> defenderDice;
  final bool attackerWins;
  final int attackerPlayerIndex;
  final int defenderPlayerIndex;
  final int? attackerTotal;
  final int? defenderTotal;
}

/// Turn transition broadcast payload.
class TurnChangedPayload {
  const TurnChangedPayload({
    required this.previousPlayerIndex,
    required this.nextPlayerIndex,
    required this.turnNumber,
    this.reinforcementDice = 0,
  });

  factory TurnChangedPayload.fromJson(Map<String, dynamic> json) {
    return TurnChangedPayload(
      previousPlayerIndex: (json['previousPlayerIndex'] as num?)?.toInt() ?? 0,
      nextPlayerIndex: (json['nextPlayerIndex'] as num?)?.toInt() ?? (json['currentPlayerIndex'] as num?)?.toInt() ?? 0,
      turnNumber: (json['turnNumber'] as num?)?.toInt() ?? 1,
      reinforcementDice: (json['reinforcementDice'] as num?)?.toInt() ?? (json['bonusDice'] as num?)?.toInt() ?? 0,
    );
  }

  final int previousPlayerIndex;
  final int nextPlayerIndex;
  final int turnNumber;
  final int reinforcementDice;
}

/// Chat message broadcast payload.
class ChatMessagePayload {
  const ChatMessagePayload({
    required this.playerIndex,
    required this.senderName,
    required this.message,
    required this.timestamp,
  });

  factory ChatMessagePayload.fromJson(Map<String, dynamic> json) {
    return ChatMessagePayload(
      playerIndex: (json['playerIndex'] as num?)?.toInt() ?? 0,
      senderName: json['senderName'] as String? ?? 'Player',
      message: json['message'] as String? ?? '',
      timestamp: json['timestamp'] as String? ?? DateTime.now().toIso8601String(),
    );
  }

  final int playerIndex;
  final String senderName;
  final String message;
  final String timestamp;
}

/// Player connection status payload.
class PlayerConnectionPayload {
  const PlayerConnectionPayload({
    required this.playerIndex,
    required this.name,
    required this.connected,
  });

  factory PlayerConnectionPayload.fromJson(Map<String, dynamic> json, {required bool connected}) {
    return PlayerConnectionPayload(
      playerIndex: (json['playerIndex'] as num?)?.toInt() ?? 0,
      name: json['name'] as String? ?? 'Player',
      connected: connected,
    );
  }

  final int playerIndex;
  final String name;
  final bool connected;
}

/// Alliance proposal event payload.
class AllianceProposalPayload {
  const AllianceProposalPayload({
    required this.proposalId,
    required this.fromPlayer,
    required this.toPlayer,
  });

  factory AllianceProposalPayload.fromJson(Map<String, dynamic> json) {
    return AllianceProposalPayload(
      proposalId: json['proposalId'] as String? ?? '',
      fromPlayer: (json['fromPlayer'] as num?)?.toInt() ?? 0,
      toPlayer: (json['toPlayer'] as num?)?.toInt() ?? 1,
    );
  }

  final String proposalId;
  final int fromPlayer;
  final int toPlayer;
}

/// Player joined waiting room event payload.
class PlayerJoinedPayload {
  const PlayerJoinedPayload({
    required this.playerIndex,
    required this.name,
    required this.isAI,
    this.userId,
    this.personality,
  });

  factory PlayerJoinedPayload.fromJson(Map<String, dynamic> json) {
    return PlayerJoinedPayload(
      playerIndex: (json['playerIndex'] as num?)?.toInt() ?? 0,
      name: json['name'] as String? ?? 'Player',
      isAI: json['isAI'] as bool? ?? false,
      userId: json['userId'] as String?,
      personality: json['personality'] as String?,
    );
  }

  final int playerIndex;
  final String name;
  final bool isAI;
  final String? userId;
  final String? personality;
}

/// Player left waiting room event payload.
class PlayerLeftPayload {
  const PlayerLeftPayload({
    required this.playerIndex,
  });

  factory PlayerLeftPayload.fromJson(Map<String, dynamic> json) {
    return PlayerLeftPayload(
      playerIndex: (json['playerIndex'] as num?)?.toInt() ?? 0,
    );
  }

  final int playerIndex;
}

/// Ready state update in waiting room.
class ReadyStatePayload {
  const ReadyStatePayload({
    required this.userId,
    required this.ready,
    required this.readyPlayers,
  });

  factory ReadyStatePayload.fromJson(Map<String, dynamic> json) {
    final List<dynamic> players = (json['readyPlayers'] as List<dynamic>?) ?? <dynamic>[];
    return ReadyStatePayload(
      userId: json['userId'] as String? ?? '',
      ready: json['ready'] as bool? ?? false,
      readyPlayers: players.map((dynamic p) => p.toString()).toList(),
    );
  }

  final String userId;
  final bool ready;
  final List<String> readyPlayers;
}

/// Socket.IO client service managing game actions, streams, and state sync (Ticket 07.3).
class GameSocketService {
  GameSocketService({
    required this.token,
    String? serverUrl,
    io.Socket? socket,
  })  : serverUrl = serverUrl ?? defaultServerUrl,
        _socket = socket {
    if (_socket != null) {
      _bindSocketEvents(_socket!);
    }
  }

  static const String defaultServerUrl = 'http://localhost:3001';

  String token;
  final String serverUrl;
  io.Socket? _socket;

  final StreamController<GameState> _stateController = StreamController<GameState>.broadcast(sync: true);
  final StreamController<BattleResultPayload> _battleResultController = StreamController<BattleResultPayload>.broadcast(sync: true);
  final StreamController<TurnChangedPayload> _turnChangedController = StreamController<TurnChangedPayload>.broadcast(sync: true);
  final StreamController<int> _turnTimerController = StreamController<int>.broadcast(sync: true);
  final StreamController<ChatMessagePayload> _chatController = StreamController<ChatMessagePayload>.broadcast(sync: true);
  final StreamController<PlayerConnectionPayload> _connectionEventController = StreamController<PlayerConnectionPayload>.broadcast(sync: true);
  final StreamController<AllianceProposalPayload> _allianceProposalController = StreamController<AllianceProposalPayload>.broadcast(sync: true);
  final StreamController<PlayerJoinedPayload> _playerJoinedController = StreamController<PlayerJoinedPayload>.broadcast(sync: true);
  final StreamController<PlayerLeftPayload> _playerLeftController = StreamController<PlayerLeftPayload>.broadcast(sync: true);
  final StreamController<ReadyStatePayload> _readyStateController = StreamController<ReadyStatePayload>.broadcast(sync: true);
  final StreamController<String> _errorController = StreamController<String>.broadcast(sync: true);

  Stream<GameState> get stateStream => _stateController.stream;
  Stream<BattleResultPayload> get battleResultStream => _battleResultController.stream;
  Stream<TurnChangedPayload> get turnChangedStream => _turnChangedController.stream;
  Stream<int> get turnTimerStream => _turnTimerController.stream;
  Stream<ChatMessagePayload> get chatStream => _chatController.stream;
  Stream<PlayerConnectionPayload> get connectionEventStream => _connectionEventController.stream;
  Stream<AllianceProposalPayload> get allianceProposalStream => _allianceProposalController.stream;
  Stream<PlayerJoinedPayload> get playerJoinedStream => _playerJoinedController.stream;
  Stream<PlayerLeftPayload> get playerLeftStream => _playerLeftController.stream;
  Stream<ReadyStatePayload> get readyStateStream => _readyStateController.stream;
  Stream<String> get errorStream => _errorController.stream;

  bool get isConnected => _socket?.connected ?? false;

  void attachSocket(io.Socket socket) {
    _socket = socket;
    _bindSocketEvents(socket);
  }

  /// Connects to Socket.IO `/game` namespace.
  void connect() {
    if (_socket != null && _socket!.connected) return;

    _socket = io.io(
      '$serverUrl/game',
      io.OptionBuilder()
          .setTransports(<String>['websocket'])
          .setAuth(<String, dynamic>{'token': token})
          .enableReconnection()
          .setReconnectionAttempts(10)
          .setReconnectionDelay(1000)
          .enableAutoConnect()
          .build(),
    );

    _bindSocketEvents(_socket!);
    _socket!.connect();
  }

  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }

  void _bindSocketEvents(io.Socket socket) {
    socket.on('game:stateUpdate', (dynamic data) {
      if (data is Map<String, dynamic>) {
        final GameState state = WireDeserializer.deserializeWireState(data);
        _stateController.add(state);
      }
    });

    socket.on('game:battleResult', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _battleResultController.add(BattleResultPayload.fromJson(data));
      }
    });

    socket.on('game:turnChanged', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _turnChangedController.add(TurnChangedPayload.fromJson(data));
      }
    });

    socket.on('game:turnTimer', (dynamic data) {
      if (data is num) {
        _turnTimerController.add(data.toInt());
      } else if (data is Map<String, dynamic> && data['remaining'] is num) {
        _turnTimerController.add((data['remaining'] as num).toInt());
      }
    });

    socket.on('game:chat', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _chatController.add(ChatMessagePayload.fromJson(data));
      }
    });

    socket.on('game:playerDisconnected', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _connectionEventController.add(PlayerConnectionPayload.fromJson(data, connected: false));
      }
    });

    socket.on('game:playerReconnected', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _connectionEventController.add(PlayerConnectionPayload.fromJson(data, connected: true));
      }
    });

    socket.on('game:allianceProposal', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _allianceProposalController.add(AllianceProposalPayload.fromJson(data));
      }
    });

    socket.on('game:playerJoined', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _playerJoinedController.add(PlayerJoinedPayload.fromJson(data));
      }
    });

    socket.on('game:playerLeft', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _playerLeftController.add(PlayerLeftPayload.fromJson(data));
      }
    });

    socket.on('game:readyState', (dynamic data) {
      if (data is Map<String, dynamic>) {
        _readyStateController.add(ReadyStatePayload.fromJson(data));
      }
    });

    socket.on('game:error', (dynamic data) {
      if (data is Map<String, dynamic> && data['message'] is String) {
        _errorController.add(data['message'] as String);
      } else if (data is String) {
        _errorController.add(data);
      }
    });
  }

  // Action methods

  Future<SocketAckResult> joinGame(String gameId) {
    return _emitWithAck('game:join', <String, dynamic>{'gameId': gameId});
  }

  Future<SocketAckResult> leaveGame() {
    return _emitWithAck('game:leave', null);
  }

  Future<SocketAckResult> ready() {
    return _emitWithAck('game:ready', null);
  }

  Future<SocketAckResult> startGame(String gameId) {
    return _emitWithAck('game:start', <String, dynamic>{'gameId': gameId});
  }

  Future<SocketAckResult> attack(int fromTerritoryId, int toTerritoryId) {
    return _emitWithAck('game:attack', <String, dynamic>{
      'fromTerritoryId': fromTerritoryId,
      'toTerritoryId': toTerritoryId,
    });
  }

  Future<SocketAckResult> endTurn() {
    return _emitWithAck('game:endTurn', null);
  }

  Future<SocketAckResult> surrender() {
    return _emitWithAck('game:surrender', null);
  }

  Future<SocketAckResult> undo() {
    return _emitWithAck('game:undo', null);
  }

  Future<SocketAckResult> usePowerUp(String type, int targetTerritoryId, [int? sourceTerritoryId]) {
    return _emitWithAck('game:usePowerUp', <String, dynamic>{
      'type': type,
      'targetTerritoryId': targetTerritoryId,
      if (sourceTerritoryId != null) 'sourceTerritoryId': sourceTerritoryId,
    });
  }

  Future<SocketAckResult> proposeAlliance(int targetPlayerIndex) {
    return _emitWithAck('game:proposeAlliance', <String, dynamic>{
      'targetPlayerIndex': targetPlayerIndex,
    });
  }

  Future<SocketAckResult> respondAlliance(String proposalId, bool accept) {
    return _emitWithAck('game:respondAlliance', <String, dynamic>{
      'proposalId': proposalId,
      'accept': accept,
    });
  }

  Future<SocketAckResult> reconnectGame(String gameId) {
    return _emitWithAck('game:reconnect', <String, dynamic>{'gameId': gameId});
  }

  Future<SocketAckResult> addAI(String gameId, int slotIndex, [String? personality]) {
    return _emitWithAck('game:addAI', <String, dynamic>{
      'gameId': gameId,
      'slotIndex': slotIndex,
      if (personality != null) 'personality': personality,
    });
  }

  Future<SocketAckResult> removeAI(String gameId, int slotIndex) {
    return _emitWithAck('game:removeAI', <String, dynamic>{
      'gameId': gameId,
      'slotIndex': slotIndex,
    });
  }

  Future<SocketAckResult> swapSlot(String gameId, int targetSlotIndex) {
    return _emitWithAck('game:swapSlot', <String, dynamic>{
      'gameId': gameId,
      'targetSlotIndex': targetSlotIndex,
    });
  }

  void sendChat(String message) {
    _socket?.emit('game:chat', <String, dynamic>{'message': message});
  }

  Future<SocketAckResult> _emitWithAck(String event, dynamic payload) {
    final Completer<SocketAckResult> completer = Completer<SocketAckResult>();
    if (_socket == null) {
      completer.complete(const SocketAckResult(success: false, errorMessage: 'Socket not connected'));
      return completer.future;
    }

    if (payload != null) {
      _socket!.emitWithAck(
        event,
        payload,
        ack: (dynamic res) => completer.complete(SocketAckResult.fromRaw(res)),
      );
    } else {
      _socket!.emitWithAck(
        event,
        <String, dynamic>{},
        ack: (dynamic res) => completer.complete(SocketAckResult.fromRaw(res)),
      );
    }

    return completer.future;
  }

  void dispose() {
    disconnect();
    _stateController.close();
    _battleResultController.close();
    _turnChangedController.close();
    _turnTimerController.close();
    _chatController.close();
    _connectionEventController.close();
    _allianceProposalController.close();
    _playerJoinedController.close();
    _playerLeftController.close();
    _readyStateController.close();
    _errorController.close();
  }
}
