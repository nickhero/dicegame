import 'dart:async';
import 'dart:math' as math;

import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/controllers/online_game_controller.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/ui/screens/game_over_screen.dart';
import 'package:client_flutter/ui/screens/game_screen.dart';
import 'package:client_flutter/ui/screens/menu_screen.dart';
import 'package:client_flutter/ui/screens/multiplayer/lobby_screen.dart';
import 'package:client_flutter/ui/screens/multiplayer/login_screen.dart';
import 'package:client_flutter/ui/screens/multiplayer/waiting_room_screen.dart';
import 'package:client_flutter/ui/screens/setup_screen.dart';
import 'package:flutter/material.dart';

/// Top-level app screen destinations in the game flow.
enum AppScreen {
  menu,
  setup,
  game,
  gameOver,
  onlineLogin,
  lobby,
  waitingRoom,
}

/// Root screen coordinator orchestrating transitions between
/// MenuScreen, SetupScreen, GameScreen, GameOverScreen, and Multiplayer screens.
class SingleplayerFlowNavigator extends StatefulWidget {
  const SingleplayerFlowNavigator({
    super.key,
    this.initialScreen = AppScreen.menu,
    this.initialController,
    this.authClient,
    this.lobbyClient,
    this.socketService,
  });

  final AppScreen initialScreen;
  final GameController? initialController;
  final AuthClient? authClient;
  final LobbyClient? lobbyClient;
  final GameSocketService? socketService;

  @override
  State<SingleplayerFlowNavigator> createState() =>
      SingleplayerFlowNavigatorState();
}

class SingleplayerFlowNavigatorState
    extends State<SingleplayerFlowNavigator> {
  late AppScreen _currentScreen;
  GameController? _controller;
  StreamSubscription<GameOverEvent>? _gameOverSub;

  late final AuthClient _authClient;
  LobbyClient? _lobbyClient;
  GameSocketService? _socketService;
  GameRoomSummary? _currentRoom;

  GameConfig? _lastConfig;
  int? _lastSeed;
  GameState? _finalState;
  MatchTimeline? _finalTimeline;

  AppScreen get currentScreen => _currentScreen;
  GameController? get controller => _controller;

  @override
  void initState() {
    super.initState();
    _currentScreen = widget.initialScreen;
    _authClient = widget.authClient ?? AuthClient(storage: InMemorySessionStorage());
    _lobbyClient = widget.lobbyClient;
    _socketService = widget.socketService;

    if (widget.initialController != null) {
      _lastConfig = widget.initialController!.state.config;
      _lastSeed = widget.initialController!.state.seed;
      _attachController(widget.initialController!);
    }
  }

  @override
  void dispose() {
    _gameOverSub?.cancel();
    _controller?.dispose();
    super.dispose();
  }

  void _attachController(GameController ctrl) {
    _gameOverSub?.cancel();
    _controller?.dispose();
    _controller = ctrl;

    _gameOverSub = ctrl.gameOverStream.listen((GameOverEvent event) {
      if (!mounted) return;
      setState(() {
        _finalState = ctrl.state;
        _finalTimeline = ctrl is LocalGameController ? ctrl.timeline : MatchTimeline();
        _currentScreen = AppScreen.gameOver;
      });
    });
  }

  void goToMenu() {
    setState(() => _currentScreen = AppScreen.menu);
  }

  void goToSetup() {
    setState(() => _currentScreen = AppScreen.setup);
  }

  void goToOnline() {
    if (_authClient.isAuthenticated && _authClient.token != null) {
      _ensureOnlineClients(_authClient.token!);
      setState(() => _currentScreen = AppScreen.lobby);
    } else {
      setState(() => _currentScreen = AppScreen.onlineLogin);
    }
  }

  void _ensureOnlineClients(String token) {
    _lobbyClient ??= widget.lobbyClient ?? LobbyClient(token: token);
    _socketService ??= widget.socketService ?? GameSocketService(token: token);
  }

  void onAuthenticated(AuthResponse auth) {
    _ensureOnlineClients(auth.token);
    setState(() => _currentScreen = AppScreen.lobby);
  }

  void onJoinWaitingRoom(GameRoomSummary room) {
    _currentRoom = room;
    setState(() => _currentScreen = AppScreen.waitingRoom);
  }

  void startOnlineMatch(GameState initialState) {
    int? localIdx;
    final String? myName = _authClient.user?.name;
    if (myName != null) {
      final int idx = initialState.players.indexWhere((p) => p.name == myName);
      if (idx >= 0) localIdx = idx;
    }

    final OnlineGameController onlineCtrl = OnlineGameController(
      socketService: _socketService!,
      initialState: initialState,
      localPlayerIndex: localIdx ?? 0,
    );
    _attachController(onlineCtrl);
    setState(() => _currentScreen = AppScreen.game);
  }

  void startMatch(GameConfig config, [int? seed]) {
    final int matchSeed = seed ?? math.Random().nextInt(100000) + 1;
    _lastConfig = config;
    _lastSeed = matchSeed;

    final LocalGameController ctrl = LocalGameController.fromConfig(
      config,
      localPlayerIndex: 0,
      seedOverride: matchSeed,
    );
    _attachController(ctrl);
    setState(() => _currentScreen = AppScreen.game);
  }

  void playAgain() {
    if (_lastConfig != null) {
      startMatch(_lastConfig!, math.Random().nextInt(100000) + 1);
    } else {
      goToSetup();
    }
  }

  void rematchSameMap() {
    if (_lastConfig != null && _lastSeed != null) {
      startMatch(_lastConfig!, _lastSeed);
    } else {
      goToSetup();
    }
  }

  void handleSurrender() {
    if (_controller != null) {
      setState(() {
        _finalState = _controller!.state;
        _finalTimeline = _controller is LocalGameController ? (_controller! as LocalGameController).timeline : MatchTimeline();
        _currentScreen = AppScreen.gameOver;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    switch (_currentScreen) {
      case AppScreen.menu:
        return MenuScreen(
          onPlay: goToSetup,
          onOnline: goToOnline,
          onSettings: () {},
        );

      case AppScreen.setup:
        return SetupScreen(
          onStartMatch: (GameConfig config, int seed) => startMatch(config, seed),
          onBack: goToMenu,
        );

      case AppScreen.onlineLogin:
        return LoginScreen(
          authClient: _authClient,
          onAuthenticated: onAuthenticated,
          onBack: goToMenu,
        );

      case AppScreen.lobby:
        return LobbyScreen(
          authClient: _authClient,
          lobbyClient: _lobbyClient ?? LobbyClient(token: _authClient.token ?? ''),
          onJoinRoom: onJoinWaitingRoom,
          onLogout: () {
            setState(() => _currentScreen = AppScreen.onlineLogin);
          },
          onBack: goToMenu,
        );

      case AppScreen.waitingRoom:
        return WaitingRoomScreen(
          gameId: _currentRoom?.id ?? 'game-default',
          authClient: _authClient,
          lobbyClient: _lobbyClient ?? LobbyClient(token: _authClient.token ?? ''),
          socketService: _socketService ?? GameSocketService(token: _authClient.token ?? ''),
          initialRoom: _currentRoom,
          onLeave: () {
            setState(() => _currentScreen = AppScreen.lobby);
          },
          onGameStarted: startOnlineMatch,
        );

      case AppScreen.game:
        if (_controller == null) {
          return const Center(child: CircularProgressIndicator());
        }
        return GameScreen(
          controller: _controller!,
          onSurrender: handleSurrender,
        );

      case AppScreen.gameOver:
        if (_finalState == null || _finalTimeline == null) {
          return const Center(child: CircularProgressIndicator());
        }
        return GameOverScreen(
          state: _finalState!,
          timeline: _finalTimeline!,
          localPlayerIndex: _controller?.localPlayerIndex,
          onPlayAgain: playAgain,
          onRematch: rematchSameMap,
          onNewMatch: goToSetup,
          onMainMenu: goToMenu,
        );
    }
  }
}
