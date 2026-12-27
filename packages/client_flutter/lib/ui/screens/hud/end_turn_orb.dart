import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Floating End-Turn Orb and tactical action cluster (Ticket 05.4, DS §5).
class EndTurnOrb extends StatelessWidget {
  const EndTurnOrb({
    required this.isHumanTurn,
    required this.activePlayerName,
    required this.activePlayerColor,
    required this.projectedReinforcements,
    required this.onEndTurn,
    required this.onUndo,
    required this.speed,
    required this.onSpeedChanged,
    super.key,
    this.canUndo = false,
  });

  final bool isHumanTurn;
  final String activePlayerName;
  final Color activePlayerColor;
  final int projectedReinforcements;
  final bool canUndo;
  final GameSpeed speed;
  final VoidCallback onEndTurn;
  final VoidCallback onUndo;
  final ValueChanged<GameSpeed> onSpeedChanged;

  void _cycleSpeed() {
    switch (speed) {
      case GameSpeed.normal:
        onSpeedChanged(GameSpeed.fast);
      case GameSpeed.fast:
        onSpeedChanged(GameSpeed.instant);
      case GameSpeed.instant:
        onSpeedChanged(GameSpeed.normal);
    }
  }

  String _speedLabel() {
    switch (speed) {
      case GameSpeed.normal:
        return '1×';
      case GameSpeed.fast:
        return '2×';
      case GameSpeed.instant:
        return '3×';
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!isHumanTurn) {
      // AI Turn indicator
      return GlassPanel(
        padding: const EdgeInsets.symmetric(horizontal: Space.l, vertical: Space.m),
        radius: Radii.chip,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            SizedBox(
              width: 14.0,
              height: 14.0,
              child: CircularProgressIndicator(
                strokeWidth: 2.0,
                color: activePlayerColor,
              ),
            ),
            const SizedBox(width: Space.s),
            Text(
              '$activePlayerName is thinking…',
              style: AppType.caption.copyWith(
                color: Palette.textPrimary,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(width: Space.m),
            TactileButton(
              label: _speedLabel(),
              variant: ButtonVariant.ghost,
              padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
              onPressed: _cycleSpeed,
            ),
          ],
        ),
      );
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: <Widget>[
        // Secondary Action: Undo
        if (canUndo) ...<Widget>[
          TactileButton(
            label: '⟲ Undo',
            variant: ButtonVariant.secondary,
            padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.m),
            onPressed: onUndo,
          ),
          const SizedBox(width: Space.s),
        ],

        // Secondary Action: Speed
        TactileButton(
          label: _speedLabel(),
          variant: ButtonVariant.ghost,
          padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.m),
          onPressed: _cycleSpeed,
        ),
        const SizedBox(width: Space.s),

        // Primary Action: End Turn Orb
        TactileButton(
          label: 'END TURN (+$projectedReinforcements)',
          variant: ButtonVariant.primary,
          playerColor: activePlayerColor,
          padding: const EdgeInsets.symmetric(horizontal: Space.xl, vertical: Space.m),
          onPressed: onEndTurn,
        ),
      ],
    );
  }
}
