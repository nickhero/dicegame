import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:socket_io_client/socket_io_client.dart' as io;

/// Thrown when the session token has expired or is invalid (401).
class AuthExpiredException implements Exception {
  const AuthExpiredException([this.message = 'Session expired, please log in again']);
  final String message;
  @override
  String toString() => 'AuthExpiredException($message)';
}

/// Generic lobby request exception.
class LobbyException implements Exception {
  const LobbyException(this.message, {this.code});
  final String message;
  final String? code;
  @override
  String toString() => code != null ? 'LobbyException($code: $message)' : 'LobbyException($message)';
}

/// Setup summary configuration for a multiplayer game room.
class GameSetupSummary {
  const GameSetupSummary({
    this.mapShape = 'rectangle',
    this.gridType = 'hex',
    this.territoryCount = 28,
    this.speed = 'normal',
    this.powerUps = true,
    this.fogOfWar = false,
    this.alliances = false,
  });

  factory GameSetupSummary.fromJson(Map<String, dynamic> json) {
    return GameSetupSummary(
      mapShape: json['mapShape'] as String? ?? 'rectangle',
      gridType: json['gridType'] as String? ?? 'hex',
      territoryCount: json['territoryCount'] as int? ?? 28,
      speed: json['speed'] as String? ?? 'normal',
      powerUps: json['powerUps'] as bool? ?? true,
      fogOfWar: json['fogOfWar'] as bool? ?? false,
      alliances: json['alliances'] as bool? ?? false,
    );
  }

  final String mapShape;
  final String gridType;
  final int territoryCount;
  final String speed;
  final bool powerUps;
  final bool fogOfWar;
  final bool alliances;

  Map<String, dynamic> toJson() => <String, dynamic>{
        'mapShape': mapShape,
        'gridType': gridType,
        'territoryCount': territoryCount,
        'speed': speed,
        'powerUps': powerUps,
        'fogOfWar': fogOfWar,
        'alliances': alliances,
      };
}

/// Metadata and status for an active or waiting multiplayer room.
class GameRoomSummary {
  const GameRoomSummary({
    required this.id,
    required this.name,
    this.creatorName = 'Host',
    this.status = 'waiting',
    this.playerCount = 1,
    this.maxPlayers = 4,
    this.hasPassword = false,
    this.config = const GameSetupSummary(),
    this.createdAt = '',
    this.inviteCode,
  });

  factory GameRoomSummary.fromJson(Map<String, dynamic> json) {
    return GameRoomSummary(
      id: json['id'] as String,
      name: json['name'] as String? ?? 'Game Room',
      creatorName: json['creatorName'] as String? ?? 'Host',
      status: json['status'] as String? ?? 'waiting',
      playerCount: json['playerCount'] as int? ?? 1,
      maxPlayers: json['maxPlayers'] as int? ?? 4,
      hasPassword: json['hasPassword'] as bool? ?? false,
      config: json['config'] != null
          ? GameSetupSummary.fromJson(json['config'] as Map<String, dynamic>)
          : const GameSetupSummary(),
      createdAt: json['createdAt'] as String? ?? '',
      inviteCode: json['inviteCode'] as String?,
    );
  }

  final String id;
  final String name;
  final String creatorName;
  final String status;
  final int playerCount;
  final int maxPlayers;
  final bool hasPassword;
  final GameSetupSummary config;
  final String createdAt;
  final String? inviteCode;

  GameRoomSummary copyWith({
    String? name,
    String? creatorName,
    String? status,
    int? playerCount,
    int? maxPlayers,
    bool? hasPassword,
    GameSetupSummary? config,
    String? createdAt,
    String? inviteCode,
  }) {
    return GameRoomSummary(
      id: id,
      name: name ?? this.name,
      creatorName: creatorName ?? this.creatorName,
      status: status ?? this.status,
      playerCount: playerCount ?? this.playerCount,
      maxPlayers: maxPlayers ?? this.maxPlayers,
      hasPassword: hasPassword ?? this.hasPassword,
      config: config ?? this.config,
      createdAt: createdAt ?? this.createdAt,
      inviteCode: inviteCode ?? this.inviteCode,
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'name': name,
        'creatorName': creatorName,
        'status': status,
        'playerCount': playerCount,
        'maxPlayers': maxPlayers,
        'hasPassword': hasPassword,
        'config': config.toJson(),
        'createdAt': createdAt,
        if (inviteCode != null) 'inviteCode': inviteCode,
      };
}

/// Payload sent when creating a new multiplayer match room.
class CreateGameRequest {
  const CreateGameRequest({
    required this.name,
    this.maxPlayers = 4,
    this.password,
    this.config = const GameSetupSummary(),
    this.aiSlots,
  });

  final String name;
  final int maxPlayers;
  final String? password;
  final GameSetupSummary config;
  final List<Map<String, dynamic>>? aiSlots;

  Map<String, dynamic> toJson() => <String, dynamic>{
        'name': name,
        'maxPlayers': maxPlayers,
        if (password != null) 'password': password,
        'config': config.toJson(),
        if (aiSlots != null) 'aiSlots': aiSlots,
      };
}

/// Real-time lobby client for room discovery, room creation, and socket sync (Ticket 07.2).
class LobbyClient {
  LobbyClient({
    required this.token,
    String? serverUrl,
    http.Client? httpClient,
    io.Socket? lobbySocket,
  })  : serverUrl = serverUrl ?? defaultServerUrl,
        _client = httpClient ?? http.Client(),
        _lobbySocket = lobbySocket {
    if (_lobbySocket != null) {
      _bindSocketEvents(_lobbySocket!);
    }
  }

  static const String defaultServerUrl = 'http://localhost:3001';

  String token;
  final String serverUrl;
  final http.Client _client;
  io.Socket? _lobbySocket;

  final List<GameRoomSummary> _games = <GameRoomSummary>[];
  final StreamController<List<GameRoomSummary>> _gameListController =
      StreamController<List<GameRoomSummary>>.broadcast(sync: true);

  /// Stream of active lobby game rooms updated in real time.
  Stream<List<GameRoomSummary>> get gameListStream => _gameListController.stream;

  /// Current cached list of open lobby games.
  List<GameRoomSummary> get games => List<GameRoomSummary>.unmodifiable(_games);

  Map<String, String> get _headers => <String, String>{
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      };

  void updateToken(String newToken) {
    token = newToken;
  }

  void attachSocket(io.Socket socket) {
    _lobbySocket = socket;
    _bindSocketEvents(socket);
  }

  /// Connects to Socket.IO `/lobby` namespace with JWT handshake authentication.
  void connectSocket() {
    if (_lobbySocket != null && _lobbySocket!.connected) return;

    _lobbySocket = io.io(
      '$serverUrl/lobby',
      io.OptionBuilder()
          .setTransports(<String>['websocket'])
          .setAuth(<String, dynamic>{'token': token})
          .enableAutoConnect()
          .build(),
    );

    _bindSocketEvents(_lobbySocket!);
    _lobbySocket!.connect();
  }

  void disconnectSocket() {
    _lobbySocket?.disconnect();
    _lobbySocket?.dispose();
    _lobbySocket = null;
  }

  void _bindSocketEvents(io.Socket socket) {
    socket.on('lobby:gameList', (dynamic data) {
      if (data is List) {
        _games.clear();
        for (final dynamic item in data) {
          if (item is Map<String, dynamic>) {
            _games.add(GameRoomSummary.fromJson(item));
          }
        }
        _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
      }
    });

    socket.on('lobby:gameCreated', (dynamic data) {
      if (data is Map<String, dynamic>) {
        final GameRoomSummary game = GameRoomSummary.fromJson(data);
        _games.removeWhere((GameRoomSummary g) => g.id == game.id);
        _games.add(game);
        _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
      }
    });

    socket.on('lobby:gameUpdated', (dynamic data) {
      if (data is Map<String, dynamic>) {
        final GameRoomSummary updated = GameRoomSummary.fromJson(data);
        final int idx = _games.indexWhere((GameRoomSummary g) => g.id == updated.id);
        if (idx != -1) {
          _games[idx] = updated;
        } else {
          _games.add(updated);
        }
        _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
      }
    });

    socket.on('lobby:gameRemoved', (dynamic data) {
      final String? gameId = data is String
          ? data
          : (data is Map<String, dynamic> ? data['gameId'] as String? : null);
      if (gameId != null) {
        _games.removeWhere((GameRoomSummary g) => g.id == gameId);
        _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
      }
    });

    socket.on('lobby:playerCount', (dynamic data) {
      if (data is Map<String, dynamic>) {
        final String? gameId = data['gameId'] as String?;
        final int? count = data['count'] as int?;
        if (gameId != null && count != null) {
          final int idx = _games.indexWhere((GameRoomSummary g) => g.id == gameId);
          if (idx != -1) {
            _games[idx] = _games[idx].copyWith(playerCount: count);
            _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
          }
        }
      }
    });
  }

  /// REST: Fetches all open waiting games (`GET /api/games`).
  Future<List<GameRoomSummary>> getGames() async {
    final Uri uri = Uri.parse('$serverUrl/api/games');
    final http.Response res = await _client.get(uri, headers: _headers);

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode != 200) throw const LobbyException('Failed to fetch games');

    final dynamic data = jsonDecode(res.body);
    if (data is List) {
      _games.clear();
      for (final dynamic item in data) {
        if (item is Map<String, dynamic>) {
          _games.add(GameRoomSummary.fromJson(item));
        }
      }
      _gameListController.add(List<GameRoomSummary>.unmodifiable(_games));
      return List<GameRoomSummary>.unmodifiable(_games);
    }
    return <GameRoomSummary>[];
  }

  /// REST: Fetches a single game's details (`GET /api/games/:id`).
  Future<GameRoomSummary> getGame(String gameId) async {
    final Uri uri = Uri.parse('$serverUrl/api/games/$gameId');
    final http.Response res = await _client.get(uri, headers: _headers);

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode != 200) throw const LobbyException('Game not found');

    final dynamic data = jsonDecode(res.body);
    return GameRoomSummary.fromJson(data as Map<String, dynamic>);
  }

  /// REST: Creates a new game room (`POST /api/games`).
  Future<GameRoomSummary> createGame(CreateGameRequest request) async {
    final Uri uri = Uri.parse('$serverUrl/api/games');
    final http.Response res = await _client.post(
      uri,
      headers: _headers,
      body: jsonEncode(request.toJson()),
    );

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final String message = _extractErrorMessage(res, fallback: 'Failed to create game');
      throw LobbyException(message);
    }

    final dynamic data = jsonDecode(res.body);
    return GameRoomSummary.fromJson(data as Map<String, dynamic>);
  }

  /// REST: Joins a game room (`POST /api/games/:id/join`).
  Future<void> joinGame(String gameId, {String? password}) async {
    final Uri uri = Uri.parse('$serverUrl/api/games/$gameId/join');
    final http.Response res = await _client.post(
      uri,
      headers: _headers,
      body: jsonEncode(<String, dynamic>{
        if (password != null) 'password': password,
      }),
    );

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final String message = _extractErrorMessage(res, fallback: 'Failed to join game');
      throw LobbyException(message);
    }
  }

  /// REST: Leaves a game room (`POST /api/games/:id/leave`).
  Future<void> leaveGame(String gameId) async {
    final Uri uri = Uri.parse('$serverUrl/api/games/$gameId/leave');
    final http.Response res = await _client.post(uri, headers: _headers);

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw const LobbyException('Failed to leave game');
    }
  }

  /// REST: Starts a match from waiting room (`POST /api/games/:id/start`).
  Future<void> startGame(String gameId) async {
    final Uri uri = Uri.parse('$serverUrl/api/games/$gameId/start');
    final http.Response res = await _client.post(uri, headers: _headers);

    if (res.statusCode == 401) throw const AuthExpiredException();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final String message = _extractErrorMessage(res, fallback: 'Failed to start game');
      throw LobbyException(message);
    }
  }

  /// REST: Resolves an invite code (`GET /api/games/invite/:code`).
  Future<GameRoomSummary?> resolveInvite(String code) async {
    final Uri uri = Uri.parse('$serverUrl/api/games/invite/$code');
    final http.Response res = await _client.get(uri, headers: _headers);

    if (res.statusCode != 200) return null;
    final dynamic data = jsonDecode(res.body);
    if (data is Map<String, dynamic>) {
      return GameRoomSummary.fromJson(data);
    }
    return null;
  }

  void dispose() {
    disconnectSocket();
    _gameListController.close();
  }

  String _extractErrorMessage(http.Response res, {required String fallback}) {
    try {
      final dynamic decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) {
        if (decoded['error'] is Map<String, dynamic>) {
          final dynamic msg = (decoded['error'] as Map<String, dynamic>)['message'];
          if (msg is String && msg.isNotEmpty) return msg;
        }
        if (decoded['message'] is String && (decoded['message'] as String).isNotEmpty) {
          return decoded['message'] as String;
        }
      }
    } catch (_) {}
    return fallback;
  }
}
