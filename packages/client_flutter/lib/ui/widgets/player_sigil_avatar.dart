import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/player_sigils.dart';
import 'package:flutter/widgets.dart';

/// Circular avatar showing player ramp gradient, sigil, and optional active ring (Ticket 05.1).
class PlayerSigilAvatar extends StatelessWidget {
  const PlayerSigilAvatar({
    required this.playerIndex,
    super.key,
    this.size = 36.0,
    this.isActive = false,
  });

  final int playerIndex;
  final double size;
  final bool isActive;

  @override
  Widget build(BuildContext context) {
    final PlayerRamp ramp = PlayerPalette.forPlayer(playerIndex);
    final double innerSize = isActive ? size - 6.0 : size;

    return SizedBox(
      width: size,
      height: size,
      child: Stack(
        alignment: Alignment.center,
        children: <Widget>[
          // Active breathing outer ring
          if (isActive)
            Container(
              width: size,
              height: size,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: ramp.base, width: 2.0),
                boxShadow: <BoxShadow>[
                  BoxShadow(
                    color: ramp.glow,
                    blurRadius: 8.0,
                    spreadRadius: 1.0,
                  ),
                ],
              ),
            ),

          // Player Ramp Avatar Body
          Container(
            width: innerSize,
            height: innerSize,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: <Color>[ramp.light, ramp.base],
              ),
              boxShadow: const <BoxShadow>[
                BoxShadow(
                  color: Color(0x66000000),
                  blurRadius: 4.0,
                  offset: Offset(0, 2),
                ),
              ],
            ),
            child: Center(
              child: Text(
                PlayerSigils.sigilChar(playerIndex),
                style: TextStyle(
                  fontSize: innerSize * 0.48,
                  fontWeight: FontWeight.w900,
                  color: ramp.ink,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
