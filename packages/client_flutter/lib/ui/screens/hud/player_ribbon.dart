import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:flutter/material.dart';

/// Top-left floating glass ribbon displaying active and ranked players (Ticket 05.4, DS §1).
class PlayerRibbon extends StatelessWidget {
  const PlayerRibbon({
    required this.state,
    super.key,
    this.activePlayerIndex,
  });

  final GameState state;
  final int? activePlayerIndex;

  @override
  Widget build(BuildContext context) {
    final int current = activePlayerIndex ?? state.currentPlayerIndex;

    // Calculate stats per player
    final Map<int, ({int territories, int dice})> stats = <int, ({int territories, int dice})>{};
    for (final Player p in state.players) {
      int lands = 0;
      int diceTotal = 0;
      for (final Territory t in state.territories) {
        if (t.ownerIndex == p.id) {
          lands++;
          diceTotal += t.diceCount;
        }
      }
      stats[p.id] = (territories: lands, dice: diceTotal);
    }

    return GlassPanel(
      padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xs),
      radius: Radii.chip,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: state.players.map((Player p) {
          final bool isActive = p.id == current;
          final ({int dice, int territories}) playerStat =
              stats[p.id] ?? (territories: 0, dice: 0);
          final bool isEliminated = playerStat.territories == 0;
          final PlayerRamp ramp = PlayerPalette.forPlayer(p.id);

          return AnimatedContainer(
            duration: AppDurations.short,
            curve: AppCurves.pop,
            margin: const EdgeInsets.symmetric(horizontal: 2.0),
            padding: EdgeInsets.symmetric(
              horizontal: isActive ? Space.s : Space.xxs,
              vertical: Space.xxs,
            ),
            decoration: BoxDecoration(
              color: isActive
                  ? ramp.base.withValues(alpha: 0.18)
                  : Colors.transparent,
              borderRadius: BorderRadius.circular(Radii.chip),
              border: isActive
                  ? Border.all(color: ramp.base, width: 1.2)
                  : null,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Opacity(
                  opacity: isEliminated ? 0.35 : 1.0,
                  child: PlayerSigilAvatar(
                    playerIndex: p.id,
                    size: 24.0,
                    isActive: isActive,
                  ),
                ),
                const SizedBox(width: Space.xs),
                Text(
                  '${playerStat.territories}',
                  style: AppType.stat.copyWith(
                    fontSize: 13.0,
                    color: isEliminated
                        ? Palette.textTertiary
                        : (isActive ? Palette.textPrimary : Palette.textSecondary),
                    fontWeight: isActive ? FontWeight.w800 : FontWeight.w600,
                  ),
                ),
                if (isActive) ...<Widget>[
                  const SizedBox(width: Space.xs),
                  Text(
                    '(${playerStat.dice} 🎲)',
                    style: AppType.caption.copyWith(
                      fontSize: 11.0,
                      color: ramp.base,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ],
            ),
          );
        }).toList(),
      ),
    );
  }
}
