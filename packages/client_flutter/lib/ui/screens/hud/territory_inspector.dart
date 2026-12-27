import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Contextual bottom inspector card when a territory is selected (Ticket 05.4).
class TerritoryInspector extends StatelessWidget {
  const TerritoryInspector({
    required this.territory,
    super.key,
    this.isOwnedByHuman = false,
    this.onUsePowerUp,
    this.onDeselect,
  });

  final Territory territory;
  final bool isOwnedByHuman;
  final VoidCallback? onUsePowerUp;
  final VoidCallback? onDeselect;

  @override
  Widget build(BuildContext context) {
    final bool hasManualPowerUp = territory.powerUp == PowerUpType.fortify ||
        territory.powerUp == PowerUpType.reinforce;

    return GlassPanel(
      padding: const EdgeInsets.symmetric(horizontal: Space.l, vertical: Space.m),
      radius: Radii.m,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          PlayerSigilAvatar(
            playerIndex: territory.ownerIndex,
            size: 28.0,
          ),
          const SizedBox(width: Space.s),
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                'Territory #${territory.id}',
                style: AppType.titleM.copyWith(fontSize: 14.0),
              ),
              Text(
                '${territory.diceCount} Dice ${territory.powerUp != null ? "• ${territory.powerUp!.name.toUpperCase()}" : ""}',
                style: AppType.caption.copyWith(color: Palette.textSecondary),
              ),
            ],
          ),
          if (isOwnedByHuman && hasManualPowerUp && onUsePowerUp != null) ...<Widget>[
            const SizedBox(width: Space.m),
            TactileButton(
              label: 'Activate',
              variant: ButtonVariant.primary,
              padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
              onPressed: onUsePowerUp,
            ),
          ],
          const SizedBox(width: Space.s),
          IconButton(
            icon: const Icon(Icons.close, size: 18.0),
            color: Palette.textSecondary,
            tooltip: 'Deselect',
            onPressed: onDeselect,
          ),
        ],
      ),
    );
  }
}
