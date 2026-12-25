import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/ui/game/painters/highlight_painter.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Floating capsule pill displaying win-odds and combat modifiers (Ticket 04.5, DS §2.2).
class WinOddsPill extends StatelessWidget {
  const WinOddsPill({
    required this.winProbability,
    super.key,
    this.attackerSigil,
    this.defenderSigil,
    this.attackerPowerUp,
    this.defenderPowerUp,
  });

  final double winProbability;
  final String? attackerSigil;
  final String? defenderSigil;
  final PowerUpType? attackerPowerUp;
  final PowerUpType? defenderPowerUp;

  @override
  Widget build(BuildContext context) {
    final Color color = oddsColor(winProbability);
    final int pct = (winProbability * 100).round();

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10.0, vertical: 4.0),
      decoration: BoxDecoration(
        color: const Color(0xEB121722), // 92% glass fill
        borderRadius: BorderRadius.circular(999.0), // Chip radius
        border: Border.all(color: color, width: 1.5),
        boxShadow: const <BoxShadow>[
          BoxShadow(
            color: Color(0x66000000),
            blurRadius: 10.0,
            offset: Offset(0, 3),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (attackerSigil != null) ...<Widget>[
            Text(
              attackerSigil!,
              style: const TextStyle(
                fontSize: 12.0,
                color: Palette.textSecondary,
              ),
            ),
            const SizedBox(width: 4.0),
          ],
          if (attackerPowerUp == PowerUpType.charge) ...<Widget>[
            const Text(
              '⚡',
              style: TextStyle(fontSize: 12.0),
            ),
            const SizedBox(width: 3.0),
          ],
          Text(
            '$pct%',
            style: TextStyle(
              color: color,
              fontSize: 13.0,
              fontWeight: FontWeight.w800,
              fontFeatures: const <FontFeature>[
                FontFeature.tabularFigures(),
              ],
            ),
          ),
          if (defenderPowerUp == PowerUpType.shield) ...<Widget>[
            const SizedBox(width: 3.0),
            const Text(
              '🛡',
              style: TextStyle(fontSize: 12.0),
            ),
          ],
          if (defenderSigil != null) ...<Widget>[
            const SizedBox(width: 4.0),
            Text(
              defenderSigil!,
              style: const TextStyle(
                fontSize: 12.0,
                color: Palette.textSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
