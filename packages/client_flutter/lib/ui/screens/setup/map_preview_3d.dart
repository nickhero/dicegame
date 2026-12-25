import 'dart:math' as math;

import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/ui/game/map_widget.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Interactive 3D tilted map preview for the Match Setup Screen (Ticket 05.3, DS §5).
class MapPreview3D extends StatefulWidget {
  const MapPreview3D({
    required this.state,
    required this.seed,
    required this.onReroll,
    super.key,
  });

  final GameState state;
  final int seed;
  final VoidCallback onReroll;

  @override
  State<MapPreview3D> createState() => _MapPreview3DState();
}

class _MapPreview3DState extends State<MapPreview3D>
    with SingleTickerProviderStateMixin {
  late final AnimationController _swayController;
  double _dragAngle = 0.0;

  @override
  void initState() {
    super.initState();
    _swayController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 12),
    )..repeat();
  }

  @override
  void dispose() {
    _swayController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      alignment: Alignment.center,
      children: <Widget>[
        // Soft elliptical floor shadow
        Positioned(
          bottom: 30.0,
          child: Container(
            width: 320.0,
            height: 48.0,
            decoration: const BoxDecoration(
              shape: BoxShape.circle,
              boxShadow: <BoxShadow>[
                BoxShadow(
                  color: Color(0x99000000),
                  blurRadius: 40.0,
                  spreadRadius: 10.0,
                ),
              ],
            ),
          ),
        ),

        // Interactive 3D tilted board
        GestureDetector(
          onHorizontalDragUpdate: (DragUpdateDetails details) {
            setState(() {
              _dragAngle += details.primaryDelta! * 0.005;
              _dragAngle = _dragAngle.clamp(-0.45, 0.45);
            });
          },
          onHorizontalDragEnd: (_) {
            setState(() {
              _dragAngle = 0.0; // Snaps back
            });
          },
          child: AnimatedBuilder(
            animation: _swayController,
            builder: (BuildContext context, Widget? child) {
              final double sway =
                  math.sin(_swayController.value * 2 * math.pi) * 0.04;
              final double totalZ = _dragAngle + sway;

              final Matrix4 transform = Matrix4.identity()
                ..setEntry(3, 2, 0.0012) // Perspective
                ..rotateX(-0.55) // Tilt back
                ..rotateZ(totalZ); // Subtle sway & drag

              return Transform(
                alignment: Alignment.center,
                transform: transform,
                child: child,
              );
            },
            child: SizedBox(
              width: 480.0,
              height: 400.0,
              child: MapWidget(
                state: widget.state,
                showDiceCounts: false,
                lite: true,
              ),
            ),
          ),
        ),

        // Re-roll seed pill (top-right overlay)
        Positioned(
          top: Space.m,
          right: Space.m,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
            decoration: BoxDecoration(
              color: const Color(0xD9121722),
              borderRadius: BorderRadius.circular(Radii.chip),
              border: Border.all(color: const Color(0x26FFFFFF), width: 1.0),
              boxShadow: Elevation.e2,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  'Seed: #${widget.seed}',
                  style: AppType.mono.copyWith(fontSize: 11.0),
                ),
                const SizedBox(width: Space.s),
                TactileButton(
                  label: 'Re-roll',
                  variant: ButtonVariant.ghost,
                  padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
                  onPressed: widget.onReroll,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
