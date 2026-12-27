import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// Renders L0: The dark slate game board surface with a subtle radial vignette (Ticket 04.3).
class BoardBackgroundPainter extends CustomPainter {
  const BoardBackgroundPainter();

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width <= 0 || size.height <= 0) return;

    final Rect rect = Offset.zero & size;
    final Paint paint = Paint()
      ..shader = const RadialGradient(
        center: Alignment.center,
        radius: 0.85,
        colors: <Color>[
          Palette.boardLift,
          Palette.board,
        ],
        stops: <double>[0.0, 1.0],
      ).createShader(rect);

    canvas.drawRect(rect, paint);
  }

  @override
  bool shouldRepaint(covariant BoardBackgroundPainter oldDelegate) => false;
}
