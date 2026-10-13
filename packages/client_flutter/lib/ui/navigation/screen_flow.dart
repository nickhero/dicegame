import 'dart:async';
import 'dart:math' as math;

import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/ui/screens/game_over_screen.dart';
import 'package:client_flutter/ui/screens/game_screen.dart';
import 'package:client_flutter/ui/screens/menu_screen.dart';
import 'package:client_flutter/ui/screens/setup_screen.dart';
import 'package:flutter/material.dart';

/// Top-level app screen destinations in the singleplayer flow.
enum AppScreen {
  menu,
  setup,
  game,
  gameOver,
}

/// Root singleplayer screen coordinator orchestrating transitions between
/// MenuScreen, SetupScreen, GameScreen, and GameOverScreen (Ticket 05.7).
class SingleplayerFlowNavigator extends StatefulWidget {
  const SingleplayerFlowNavigator({
    super.key,
    this.initialScreen = AppScreen.menu,
    this.initialController,
  });

  final AppScreen initialScreen;
  final LocalGameController? initialController;

  @override
  State<SingleplayerFlowNavigator> createState() =>
      SingleplayerFlowNavigatorState();
}

class SingleplayerFlowNavigatorState
    extends State<SingleplayerFlowNavigator> {
  late AppScreen _currentScreen;
  LocalGameController? _controller;
  StreamSubscription<GameOverEvent>? _gameOverSub;

  GameConfig? _lastConfig;
  int? _lastSeed;
  GameState? _finalState;
  MatchTimeline? _finalTimeline;

  AppScreen get currentScreen => _currentScreen;
  LocalGameController? get controller => _controller;

  @override
  void initState() {
    super.initState();
    _currentScreen = widget.initialScreen;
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

  void _attachController(LocalGameController ctrl) {
    _gameOverSub?.cancel();
    _controller?.dispose();
    _controller = ctrl;

    _gameOverSub = ctrl.gameOverStream.listen((GameOverEvent event) {
      if (!mounted) return;
      setState(() {
        _finalState = ctrl.state;
        _finalTimeline = ctrl.timeline;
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
        _finalTimeline = _controller!.timeline;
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
          onSettings: () {},
        );

      case AppScreen.setup:
        return SetupScreen(
          onStartMatch: (GameConfig config, int seed) => startMatch(config, seed),
          onBack: goToMenu,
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
