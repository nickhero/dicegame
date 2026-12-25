import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/game_card.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:client_flutter/ui/widgets/segmented_pill.dart';
import 'package:flutter/material.dart';

/// Configurable player slot card with Human/AI selector and personality chips (Ticket 05.3).
class PlayerSlotCard extends StatelessWidget {
  const PlayerSlotCard({
    required this.slotIndex,
    required this.name,
    required this.isHuman,
    required this.personality,
    required this.onHumanChanged,
    required this.onPersonalityChanged,
    super.key,
    this.colorIndex,
    this.canRemove = false,
    this.onRemove,
  });

  final int slotIndex;
  final int? colorIndex;
  final String name;
  final bool isHuman;
  final AIPersonalityType personality;
  final bool canRemove;
  final ValueChanged<bool> onHumanChanged;
  final ValueChanged<AIPersonalityType> onPersonalityChanged;
  final VoidCallback? onRemove;

  static const List<AIPersonalityType> _personalities = <AIPersonalityType>[
    AIPersonalityType.turtle,
    AIPersonalityType.cautious,
    AIPersonalityType.balanced,
    AIPersonalityType.expansionist,
    AIPersonalityType.aggressive,
    AIPersonalityType.reckless,
  ];

  String _flavorFor(AIPersonalityType type) {
    switch (type) {
      case AIPersonalityType.turtle:
        return 'Hoards dice, rarely attacks';
      case AIPersonalityType.cautious:
        return 'High odds only, steady defense';
      case AIPersonalityType.balanced:
        return 'Calculated tactical strikes';
      case AIPersonalityType.expansionist:
        return 'Spreads outward to claim LCC';
      case AIPersonalityType.aggressive:
        return 'Relentless attacks on neighbors';
      case AIPersonalityType.reckless:
        return 'Attacks on equal odds, high chaos';
    }
  }

  @override
  Widget build(BuildContext context) {
    final int effectiveColor = colorIndex ?? slotIndex;

    return GameCard(
      padding: const EdgeInsets.all(Space.m),
      radius: Radii.m,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          // Slot Header: Avatar, Name, Type Pill, Remove
          Row(
            children: <Widget>[
              PlayerSigilAvatar(
                playerIndex: effectiveColor,
                size: 32.0,
              ),
              const SizedBox(width: Space.s),
              Expanded(
                child: Text(
                  name,
                  style: AppType.titleM.copyWith(fontSize: 15.0),
                ),
              ),
              SizedBox(
                width: 140.0,
                child: SegmentedPill<bool>(
                  options: const <bool>[true, false],
                  selected: isHuman,
                  labelBuilder: (bool h) => h ? 'Human' : 'AI',
                  onChanged: onHumanChanged,
                ),
              ),
              if (canRemove) ...<Widget>[
                const SizedBox(width: Space.xs),
                IconButton(
                  icon: const Icon(Icons.remove_circle_outline, size: 20.0),
                  color: Palette.defeat,
                  tooltip: 'Remove Slot',
                  onPressed: onRemove,
                ),
              ],
            ],
          ),

          // If AI: Horizontal Personality Selector
          if (!isHuman) ...<Widget>[
            const SizedBox(height: Space.s),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: _personalities.map((AIPersonalityType p) {
                  final bool isSelected = p == personality;
                  return Padding(
                    padding: const EdgeInsets.only(right: Space.xs),
                    child: ChoiceChip(
                      label: Text(
                        p.name.toUpperCase(),
                        style: AppType.caption.copyWith(
                          fontSize: 10.0,
                          fontWeight: FontWeight.w700,
                          color: isSelected
                              ? Palette.ink
                              : Palette.textSecondary,
                        ),
                      ),
                      selected: isSelected,
                      selectedColor: Palette.accent,
                      backgroundColor: Palette.surfaceHigh,
                      padding: const EdgeInsets.symmetric(horizontal: Space.xs),
                      onSelected: (_) => onPersonalityChanged(p),
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: Space.xxs),
            Text(
              _flavorFor(personality),
              style: AppType.caption.copyWith(
                fontSize: 11.0,
                color: Palette.textTertiary,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
