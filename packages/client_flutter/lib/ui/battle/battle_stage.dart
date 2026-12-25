import 'dart:ui' as ui;

import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/ui/battle/battle_tier.dart';
import 'package:client_flutter/ui/battle/score_counter.dart';
import 'package:client_flutter/ui/battle/tug_of_war_bar.dart';
import 'package:client_flutter/ui/game/painters/dice_sprite_atlas.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';

/// Single glossy ceramic die icon for battle duel stages.
class CeramicDieWidget extends StatelessWidget {
  const CeramicDieWidget({
    required this.pip,
    required this.ramp,
    this.size = 28.0,
    super.key,
  });

  final int pip;
  final PlayerRamp ramp;
  final double size;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _CeramicDiePainter(pip: pip, ramp: ramp),
      ),
    );
  }
}

class _CeramicDiePainter extends CustomPainter {
  const _CeramicDiePainter({
    required this.pip,
    required this.ramp,
  });

  final int pip;
  final PlayerRamp ramp;

  @override
  void paint(Canvas canvas, Size size) {
    final Rect rect = Offset.zero & size;
    paintCeramicDie(canvas, ramp, pip, rect);
  }

  @override
  bool shouldRepaint(_CeramicDiePainter oldDelegate) {
    return oldDelegate.pip != pip || oldDelegate.ramp != ramp;
  }
}

/// Glass Battle Stage strip presented during tactical duels (Ticket 05.5, DS §3, §7).
class BattleStage extends StatefulWidget {
  const BattleStage({
    required this.event,
    required this.attackerName,
    required this.defenderName,
    super.key,
    this.tier = BattleTier.t1Stage,
    this.onDismiss,
  });

  final BattleEvent event;
  final String attackerName;
  final String defenderName;
  final BattleTier tier;
  final VoidCallback? onDismiss;

  @override
  State<BattleStage> createState() => _BattleStageState();
}

class _BattleStageState extends State<BattleStage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  bool _isSettled = false;
  final FocusNode _focusNode = FocusNode();

  @override
  void initState() {
    super.initState();
    final Duration duration = widget.tier == BattleTier.t2Clutch
        ? const Duration(milliseconds: 2200)
        : const Duration(milliseconds: 1400);

    _controller = AnimationController(vsync: this, duration: duration)
      ..forward().then((_) {
        if (mounted) {
          setState(() => _isSettled = true);
          _announceVerdict();
        }
      });
  }

  @override
  void dispose() {
    _focusNode.dispose();
    _controller.dispose();
    super.dispose();
  }

  void _announceVerdict() {
    final String verdict = widget.event.attackerWon ? 'conquered' : 'repelled';
    final String msg =
        'Attack from ${widget.attackerName} on ${widget.defenderName}: '
        '${widget.event.attackerTotal} versus ${widget.event.defenderTotal}, $verdict.';
    final ui.FlutterView? view = View.maybeOf(context) ??
        WidgetsBinding.instance.platformDispatcher.views.firstOrNull;
    if (view != null) {
      SemanticsService.sendAnnouncement(view, msg, TextDirection.ltr);
    }
  }

  void _skip() {
    if (_isSettled) {
      widget.onDismiss?.call();
    } else {
      _controller.value = 1.0;
      setState(() => _isSettled = true);
      _announceVerdict();
    }
  }

  @override
  Widget build(BuildContext context) {
    final PlayerRamp attackerRamp =
        PlayerPalette.forPlayer(widget.event.attackerPlayerIndex);
    final PlayerRamp defenderRamp =
        PlayerPalette.forPlayer(widget.event.defenderPlayerIndex);

    final bool isClutch = widget.tier == BattleTier.t2Clutch;

    return Focus(
      focusNode: _focusNode,
      autofocus: true,
      onKeyEvent: (FocusNode node, KeyEvent event) {
        if (event is KeyDownEvent &&
            (event.logicalKey == LogicalKeyboardKey.space ||
             event.logicalKey == LogicalKeyboardKey.enter ||
             event.logicalKey == LogicalKeyboardKey.escape)) {
          _skip();
          return KeyEventResult.handled;
        }
        return KeyEventResult.ignored;
      },
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _skip,
        child: Stack(
          children: <Widget>[
            // 1. T2 Clutch letterboxing & vignette
            if (isClutch) ...<Widget>[
              Positioned.fill(
                child: Container(
                  color: Colors.black.withValues(alpha: 0.65),
                ),
              ),
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: 28.0,
                child: Container(color: Colors.black),
              ),
              Positioned(
                bottom: 0,
                left: 0,
                right: 0,
                height: 28.0,
                child: Container(color: Colors.black),
              ),
            ],

            // 2. Sliding Glass Battle Stage Strip
            Align(
              alignment: Alignment.bottomCenter,
              child: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(Space.m),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 680.0),
                    child: GlassPanel(
                      padding: const EdgeInsets.all(Space.l),
                      radius: Radii.l,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          // Header: Attacker vs Defender
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: <Widget>[
                              // Attacker info
                              Row(
                                children: <Widget>[
                                  PlayerSigilAvatar(
                                    playerIndex: widget.event.attackerPlayerIndex,
                                    size: 24.0,
                                  ),
                                  const SizedBox(width: Space.xs),
                                  Text(
                                    widget.attackerName.toUpperCase(),
                                    style: AppType.label.copyWith(
                                      color: attackerRamp.base,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const SizedBox(width: Space.xxs),
                                  Text(
                                    '· #${widget.event.attackerId}',
                                    style: AppType.caption.copyWith(
                                      color: Palette.textSecondary,
                                    ),
                                  ),
                                ],
                              ),

                              // VS Label
                              Text(
                                'VS',
                                style: AppType.label.copyWith(
                                  color: Palette.textTertiary,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),

                              // Defender info
                              Row(
                                children: <Widget>[
                                  Text(
                                    '#${widget.event.defenderId} ·',
                                    style: AppType.caption.copyWith(
                                      color: Palette.textSecondary,
                                    ),
                                  ),
                                  const SizedBox(width: Space.xxs),
                                  Text(
                                    widget.defenderName.toUpperCase(),
                                    style: AppType.label.copyWith(
                                      color: defenderRamp.base,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const SizedBox(width: Space.xs),
                                  PlayerSigilAvatar(
                                    playerIndex: widget.event.defenderPlayerIndex,
                                    size: 24.0,
                                  ),
                                ],
                              ),
                            ],
                          ),
                          const SizedBox(height: Space.m),

                          // Duel Arena: Dice & Scores
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: <Widget>[
                              // Attacker Column
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Wrap(
                                      spacing: Space.xs,
                                      runSpacing: Space.xs,
                                      children: <Widget>[
                                        for (final int pip in widget.event.attackerDice)
                                          CeramicDieWidget(
                                            pip: pip,
                                            ramp: attackerRamp,
                                            size: 26.0,
                                          ),
                                        if (widget.event.attackerHadCharge)
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: Space.xs,
                                              vertical: 2.0,
                                            ),
                                            decoration: BoxDecoration(
                                              color: Palette.accent.withValues(alpha: 0.2),
                                              borderRadius: BorderRadius.circular(Radii.s),
                                            ),
                                            child: Text(
                                              '⚡+2',
                                              style: AppType.caption.copyWith(
                                                color: Palette.accent,
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: Space.s),
                                    ScoreCounter(
                                      value: widget.event.attackerTotal,
                                      color: attackerRamp.base,
                                      fontSize: 34.0,
                                    ),
                                  ],
                                ),
                              ),

                              // Verdict Stamp (Center)
                              AnimatedOpacity(
                                duration: AppDurations.short,
                                opacity: _isSettled ? 1.0 : 0.0,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: Space.m,
                                    vertical: Space.xs,
                                  ),
                                  decoration: BoxDecoration(
                                    color: (widget.event.attackerWon
                                            ? attackerRamp.base
                                            : defenderRamp.base)
                                        .withValues(alpha: 0.2),
                                    border: Border.all(
                                      color: widget.event.attackerWon
                                          ? attackerRamp.base
                                          : defenderRamp.base,
                                      width: 1.5,
                                    ),
                                    borderRadius: BorderRadius.circular(Radii.s),
                                  ),
                                  child: Text(
                                    widget.event.attackerWon ? 'CONQUERED' : 'REPELLED',
                                    style: AppType.titleM.copyWith(
                                      fontSize: 14.0,
                                      color: widget.event.attackerWon
                                          ? attackerRamp.base
                                          : defenderRamp.base,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 1.2,
                                    ),
                                  ),
                                ),
                              ),

                              // Defender Column
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: <Widget>[
                                    Wrap(
                                      spacing: Space.xs,
                                      runSpacing: Space.xs,
                                      alignment: WrapAlignment.end,
                                      children: <Widget>[
                                        for (final int pip in widget.event.defenderDice)
                                          CeramicDieWidget(
                                            pip: pip,
                                            ramp: defenderRamp,
                                            size: 26.0,
                                          ),
                                        if (widget.event.defenderHadShield)
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: Space.xs,
                                              vertical: 2.0,
                                            ),
                                            decoration: BoxDecoration(
                                              color: Palette.accent.withValues(alpha: 0.2),
                                              borderRadius: BorderRadius.circular(Radii.s),
                                            ),
                                            child: Text(
                                              '🛡+3',
                                              style: AppType.caption.copyWith(
                                                color: Palette.accent,
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: Space.s),
                                    ScoreCounter(
                                      value: widget.event.defenderTotal,
                                      color: defenderRamp.base,
                                      bonusModifier:
                                          widget.event.defenderHadShield ? 3 : null,
                                      fontSize: 34.0,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: Space.m),

                          // Live Tug-Of-War Bar
                          TugOfWarBar(
                            attackerScore: widget.event.attackerTotal,
                            defenderScore: widget.event.defenderTotal,
                            attackerColor: attackerRamp.base,
                            defenderColor: defenderRamp.base,
                            isVerdict: _isSettled,
                            attackerWon: widget.event.attackerWon,
                          ),
                          const SizedBox(height: Space.s),

                          // Tap anywhere to skip label
                          Text(
                            _isSettled ? 'Tap to continue' : 'Tap to skip',
                            style: AppType.caption.copyWith(
                              color: Palette.textTertiary,
                              fontSize: 11.0,
                            ),
                          ),
                        ],
                      ),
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
