import 'dart:math' as math;

import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/ui/screens/game_over/medal.dart';
import 'package:client_flutter/ui/screens/game_over/stat_tile.dart';
import 'package:client_flutter/ui/screens/game_over/territory_graph.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Cinematic Game Over end-card screen with match timeline, medals and stats (Ticket 05.6, DS §7).
class GameOverScreen extends StatefulWidget {
  const GameOverScreen({
    required this.state,
    required this.timeline,
    super.key,
    this.localPlayerIndex,
    this.onPlayAgain,
    this.onRematch,
    this.onNewMatch,
    this.onMainMenu,
  });

  final GameState state;
  final MatchTimeline timeline;
  final int? localPlayerIndex;
  final VoidCallback? onPlayAgain;
  final VoidCallback? onRematch;
  final VoidCallback? onNewMatch;
  final VoidCallback? onMainMenu;

  @override
  State<GameOverScreen> createState() => _GameOverScreenState();
}

class _GameOverScreenState extends State<GameOverScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animController;
  bool _skipped = false;

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2200),
    )..forward();
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  void _skip() {
    if (!_skipped) {
      _animController.value = 1.0;
      setState(() => _skipped = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final int? winnerId = widget.state.winner;
    final Player? winner = winnerId != null && winnerId < widget.state.players.length
        ? widget.state.players[winnerId]
        : null;

    final bool isHumanWinner =
        widget.localPlayerIndex != null && winnerId == widget.localPlayerIndex;
    final bool isSpectator = widget.localPlayerIndex == null;

    final String titleText;
    final Color titleColor;
    if (isSpectator) {
      titleText = 'MATCH CONCLUDED';
      titleColor = Palette.textPrimary;
    } else if (isHumanWinner) {
      titleText = 'VICTORY';
      titleColor = const Color(0xFFFFDF70);
    } else {
      titleText = 'DEFEAT';
      titleColor = Palette.defeat;
    }

    final PlayerRamp? winnerRamp =
        winner != null ? PlayerPalette.forPlayer(winner.id) : null;

    final List<MedalInfo> medals = MedalCalculator.computeMedals(
      widget.timeline,
      winnerPlayerId: winnerId,
    );

    final int peakLcc = widget.timeline.peakLcc.values.isEmpty
        ? 0
        : widget.timeline.peakLcc.values.fold(0, math.max);

    return Scaffold(
      backgroundColor: Palette.board,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _skip,
        child: Stack(
          children: <Widget>[
            // 1. Ambient Winner Radial Glow
            if (winnerRamp != null)
              Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: RadialGradient(
                      center: const Alignment(0.0, -0.4),
                      radius: 0.9,
                      colors: <Color>[
                        winnerRamp.base.withValues(alpha: 0.16),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),

            // 2. Scrollable Content Body
            SafeArea(
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(
                    horizontal: Space.l,
                    vertical: Space.xl,
                  ),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 820.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        // Hero Title
                        Center(
                          child: Text(
                            titleText,
                            style: AppType.displayHero.copyWith(
                              color: titleColor,
                              letterSpacing: 4.0,
                              fontSize: 48.0,
                            ),
                          ),
                        ),
                        const SizedBox(height: Space.s),

                        // Winner Profile Card
                        if (winner != null && winnerRamp != null)
                          Center(
                            child: GlassPanel(
                              padding: const EdgeInsets.symmetric(
                                horizontal: Space.xl,
                                vertical: Space.m,
                              ),
                              radius: Radii.l,
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  PlayerSigilAvatar(
                                    playerIndex: winner.id,
                                    size: 40.0,
                                  ),
                                  const SizedBox(width: Space.m),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: <Widget>[
                                      Text(
                                        winner.name.toUpperCase(),
                                        style: AppType.titleM.copyWith(
                                          color: winnerRamp.base,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                      Text(
                                        'SUPREME CONQUEROR',
                                        style: AppType.caption.copyWith(
                                          color: Palette.textSecondary,
                                          letterSpacing: 1.2,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        const SizedBox(height: Space.xl),

                        // Territory Timeline Graph
                        GlassPanel(
                          padding: const EdgeInsets.all(Space.l),
                          radius: Radii.l,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                'CONQUEST TIMELINE',
                                style: AppType.label.copyWith(
                                  color: Palette.textSecondary,
                                  letterSpacing: 1.2,
                                ),
                              ),
                              const SizedBox(height: Space.m),
                              AnimatedBuilder(
                                animation: _animController,
                                builder: (BuildContext context, _) {
                                  return TerritoryGraph(
                                    timeline: widget.timeline,
                                    players: widget.state.players,
                                    progress: _animController.value,
                                  );
                                },
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: Space.l),

                        // Medals Grid
                        if (medals.isNotEmpty) ...<Widget>[
                          Text(
                            'HONORS & MEDALS',
                            style: AppType.label.copyWith(
                              color: Palette.textSecondary,
                              letterSpacing: 1.2,
                            ),
                          ),
                          const SizedBox(height: Space.s),
                          Wrap(
                            spacing: Space.m,
                            runSpacing: Space.m,
                            children: medals.map((MedalInfo medal) {
                              return MedalCard(medal: medal);
                            }).toList(),
                          ),
                          const SizedBox(height: Space.l),
                        ],

                        // Key Match Statistics
                        Text(
                          'MATCH STATISTICS',
                          style: AppType.label.copyWith(
                            color: Palette.textSecondary,
                            letterSpacing: 1.2,
                          ),
                        ),
                        const SizedBox(height: Space.s),
                        Wrap(
                          spacing: Space.m,
                          runSpacing: Space.m,
                          children: <Widget>[
                            StatTile(
                              label: 'Turns Played',
                              value: '${widget.timeline.totalTurns}',
                              icon: Icons.timer,
                            ),
                            StatTile(
                              label: 'Total Battles',
                              value: '${widget.timeline.battles.length}',
                              icon: Icons.flash_on,
                            ),
                            StatTile(
                              label: 'Best Conquests',
                              value:
                                  '${widget.timeline.mostConquests?.count ?? 0}',
                              icon: Icons.military_tech,
                            ),
                            StatTile(
                              label: 'Peak Empire LCC',
                              value: '$peakLcc',
                              icon: Icons.castle,
                              color: Palette.accent,
                            ),
                          ],
                        ),
                        const SizedBox(height: Space.xxl),

                        // Navigation Actions
                        Wrap(
                          spacing: Space.m,
                          runSpacing: Space.m,
                          alignment: WrapAlignment.center,
                          children: <Widget>[
                            if (widget.onPlayAgain != null)
                              TactileButton(
                                label: 'Play Again',
                                variant: ButtonVariant.primary,
                                playerColor: winnerRamp?.base,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: Space.xl,
                                  vertical: Space.m,
                                ),
                                onPressed: widget.onPlayAgain,
                              ),
                            if (widget.onRematch != null)
                              TactileButton(
                                label: 'Rematch Same Map',
                                variant: ButtonVariant.secondary,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: Space.l,
                                  vertical: Space.m,
                                ),
                                onPressed: widget.onRematch,
                              ),
                            if (widget.onNewMatch != null)
                              TactileButton(
                                label: 'New Setup',
                                variant: ButtonVariant.secondary,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: Space.l,
                                  vertical: Space.m,
                                ),
                                onPressed: widget.onNewMatch,
                              ),
                            if (widget.onMainMenu != null)
                              TactileButton(
                                label: 'Main Menu',
                                variant: ButtonVariant.ghost,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: Space.l,
                                  vertical: Space.m,
                                ),
                                onPressed: widget.onMainMenu,
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
