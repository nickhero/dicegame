import 'dart:math' as math;
import 'dart:ui';

import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/ui/game/map_widget.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/material.dart';

/// Living war table background: an automated AI match playing itself (Ticket 05.2).
class LivingBoardBackdrop extends StatefulWidget {
  const LivingBoardBackdrop({
    super.key,
    this.seed,
    this.lite = false,
  });

  final int? seed;
  final bool lite;

  @override
  State<LivingBoardBackdrop> createState() => _LivingBoardBackdropState();
}

class _LivingBoardBackdropState extends State<LivingBoardBackdrop>
    with SingleTickerProviderStateMixin {
  late LocalGameController _controller;
  late final AnimationController _driftController;

  @override
  void initState() {
    super.initState();
    _startBackdropMatch();
    _driftController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 40),
    )..repeat();
  }

  void _startBackdropMatch() {
    final int seed = widget.seed ?? DateTime.now().millisecondsSinceEpoch;
    _controller = LocalGameController.fromConfig(
      const GameConfig(
        playerCount: 4,
        territoryCount: 24,
        gridType: GridType.hex,
        powerUps: true,
        spectatorMode: true,
        speed: GameSpeed.fast,
      ),
      seedOverride: seed,
      localPlayerIndex: null, // Spectator: all AI
    );

    // Auto-restart when match concludes
    _controller.stateListenable.addListener(_checkGameOver);
  }

  void _checkGameOver() {
    if (_controller.state.phase == GamePhase.gameOver) {
      Future<void>.delayed(const Duration(seconds: 2), () {
        if (!mounted) return;
        setState(() {
          _controller.dispose();
          _startBackdropMatch();
        });
      });
    }
  }

  @override
  void dispose() {
    _driftController.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final GameThemeData? themeData = Theme.of(context).extension<GameThemeData>();
    final bool isLite = widget.lite || (themeData?.tier.isLite ?? false);
    final bool reduceMotion = themeData?.reduceMotion ?? false;

    return ValueListenableBuilder<GameState>(
      valueListenable: _controller.stateListenable,
      builder: (BuildContext context, GameState state, _) {
        Widget board = MapWidget(
          state: state,
          lite: isLite,
          showDiceCounts: false,
        );

        // Slow camera drift (Lissajous path ±18 dp) unless reduceMotion
        if (!reduceMotion && !isLite) {
          board = AnimatedBuilder(
            animation: _driftController,
            builder: (BuildContext context, Widget? child) {
              final double t = _driftController.value * 2 * math.pi;
              final double dx = math.sin(t) * 16.0;
              final double dy = math.cos(t * 2) * 12.0;
              return Transform.translate(
                offset: Offset(dx, dy),
                child: child,
              );
            },
            child: board,
          );
        }

        // Frosted blur filter
        if (!isLite) {
          board = ImageFiltered(
            imageFilter: ImageFilter.blur(sigmaX: 6.0, sigmaY: 6.0),
            child: board,
          );
        }

        return Stack(
          fit: StackFit.expand,
          children: <Widget>[
            board,

            // Dimmed overlay (55% board slate)
            Container(
              color: Palette.board.withValues(alpha: 0.55),
            ),

            // Radial vignette
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment.center,
                  radius: 0.85,
                  colors: <Color>[
                    Colors.transparent,
                    Palette.board.withValues(alpha: 0.80),
                  ],
                  stops: const <double>[0.4, 1.0],
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
