import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:flutter/material.dart';

/// Descriptor for a post-game tactical achievement medal (Ticket 05.6, DS §3).
class MedalInfo {
  const MedalInfo({
    required this.title,
    required this.description,
    required this.icon,
    this.badgeValue,
  });

  final String title;
  final String description;
  final IconData icon;
  final String? badgeValue;
}

/// Helper that evaluates a match timeline and produces earned medals.
class MedalCalculator {
  const MedalCalculator._();

  static List<MedalInfo> computeMedals(
    MatchTimeline timeline, {
    int? winnerPlayerId,
  }) {
    final List<MedalInfo> medals = <MedalInfo>[];

    // 1. Warlord: Most conquests
    final ({int count, int playerId})? conquests = timeline.mostConquests;
    if (conquests != null && conquests.count >= 3) {
      medals.add(
        MedalInfo(
          title: 'Warlord',
          description: 'Most conquered territories',
          icon: Icons.military_tech,
          badgeValue: '${conquests.count} lands',
        ),
      );
    }

    // 2. Iron Wall: Most successful defenses
    final ({int count, int playerId})? defenses = timeline.mostDefenses;
    if (defenses != null && defenses.count >= 2) {
      medals.add(
        MedalInfo(
          title: 'Iron Wall',
          description: 'Most attacks repelled',
          icon: Icons.shield,
          badgeValue: '${defenses.count} holds',
        ),
      );
    }

    // 3. David: Won 1-2 dice vs 7-8 dice
    if (timeline.davidWins.isNotEmpty) {
      medals.add(
        MedalInfo(
          title: 'David',
          description: 'Defeated a giant army',
          icon: Icons.auto_awesome,
          badgeValue: '${timeline.davidWins.length}x',
        ),
      );
    }

    // 4. Gambler: Lowest odds win
    final BattleRecord? lowest = timeline.lowestOddsWin;
    if (lowest != null && lowest.oddsBeforeRoll < 0.35) {
      final int pct = (lowest.oddsBeforeRoll * 100).round();
      medals.add(
        MedalInfo(
          title: 'Gambler',
          description: 'Long-shot conquest',
          icon: Icons.casino,
          badgeValue: '$pct% odds',
        ),
      );
    }

    // 5. Blitz: Fast victory (< 10 turns)
    if (timeline.totalTurns > 0 && timeline.totalTurns < 10 && winnerPlayerId != null) {
      medals.add(
        const MedalInfo(
          title: 'Blitz',
          description: 'Rapid total conquest',
          icon: Icons.bolt,
          badgeValue: '< 10 turns',
        ),
      );
    }

    // 6. Empire: Peak LCC
    int highestLcc = 0;
    for (final int lcc in timeline.peakLcc.values) {
      if (lcc > highestLcc) highestLcc = lcc;
    }
    if (highestLcc >= 5) {
      medals.add(
        MedalInfo(
          title: 'Empire',
          description: 'Massive contiguous realm',
          icon: Icons.castle,
          badgeValue: '$highestLcc lands',
        ),
      );
    }

    // Return at most 4 medals
    return medals.take(4).toList();
  }
}

/// Visual card presenting a single match medal with specular ceramic disc.
class MedalCard extends StatelessWidget {
  const MedalCard({
    required this.medal,
    super.key,
  });

  final MedalInfo medal;

  @override
  Widget build(BuildContext context) {
    return GlassPanel(
      padding: const EdgeInsets.all(Space.m),
      radius: Radii.m,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          // Ceramic Disc with Gold Rim
          Container(
            width: 44.0,
            height: 44.0,
            decoration: const BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: <Color>[
                  Color(0xFFFFDF70),
                  Color(0xFFB8860B),
                ],
              ),
              boxShadow: <BoxShadow>[
                BoxShadow(
                  color: Color(0x66FFD700),
                  blurRadius: 8.0,
                  offset: Offset(0, 2),
                ),
              ],
            ),
            child: Center(
              child: Icon(
                medal.icon,
                size: 22.0,
                color: Palette.ink,
              ),
            ),
          ),
          const SizedBox(width: Space.m),
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Text(
                    medal.title,
                    style: AppType.titleM.copyWith(fontSize: 14.0),
                  ),
                  if (medal.badgeValue != null) ...<Widget>[
                    const SizedBox(width: Space.xs),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: Space.xs,
                        vertical: 1.0,
                      ),
                      decoration: BoxDecoration(
                        color: Palette.accent.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(Radii.chip),
                      ),
                      child: Text(
                        medal.badgeValue!,
                        style: AppType.caption.copyWith(
                          fontSize: 10.0,
                          color: Palette.accent,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 2.0),
              Text(
                medal.description,
                style: AppType.caption.copyWith(color: Palette.textSecondary),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
