import 'dart:math' as math;
import 'package:flutter/material.dart';

/// Trauma controller implementing Squirrel Eiserloh's trauma/shake model.
class TraumaController with ChangeNotifier {
  TraumaController({
    this.maxOffset = 6.0,
    this.maxAngleDegrees = 0.6,
    this.decayRate = 1.6,
  });

  final double maxOffset;
  final double maxAngleDegrees;
  final double decayRate;

  double _trauma = 0.0;
  double _time = 0.0;

  double get trauma => _trauma;
  double get shake => _trauma * _trauma;

  /// Adds trauma clamped to [0, 1].
  void addTrauma(double amount) {
    _trauma = (_trauma + amount).clamp(0.0, 1.0);
    notifyListeners();
  }

  /// Convenience methods for signature game events
  void onConquest() => addTrauma(0.25);
  void onClutchWin() => addTrauma(0.55);
  void onElimination() => addTrauma(0.80);
  void onRepelled() => addTrauma(0.15);

  /// Updates trauma decay on frame delta.
  void update(double deltaSeconds) {
    if (_trauma <= 0.0) return;
    _time += deltaSeconds;
    _trauma = math.max(0.0, _trauma - (decayRate * deltaSeconds));
    notifyListeners();
  }

  /// Current 2D displacement offset.
  Offset get currentOffset {
    if (_trauma <= 0.001) return Offset.zero;
    final s = shake;
    final dx = maxOffset * s * _pseudoNoise(_time * 25.0);
    final dy = maxOffset * s * _pseudoNoise((_time * 25.0) + 100.0);
    return Offset(dx, dy);
  }

  /// Current rotation in radians.
  double get currentAngleRadians {
    if (_trauma <= 0.001) return 0.0;
    final s = shake;
    final deg = maxAngleDegrees * s * _pseudoNoise((_time * 25.0) + 200.0);
    return deg * math.pi / 180.0;
  }

  double _pseudoNoise(double t) {
    return math.sin(t) * 0.7 + math.sin(t * 2.3) * 0.3;
  }
}

/// Applies camera shake/trauma only to the wrapped board layer.
class ScreenImpact extends StatefulWidget {
  const ScreenImpact({
    required this.child,
    required this.controller,
    this.reduceMotion = false,
    super.key,
  });

  final Widget child;
  final TraumaController controller;
  final bool reduceMotion;

  @override
  State<ScreenImpact> createState() => _ScreenImpactState();
}

class _ScreenImpactState extends State<ScreenImpact>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ticker;
  DateTime _lastFrame = DateTime.now();

  @override
  void initState() {
    super.initState();
    _ticker = AnimationController.unbounded(vsync: this)
      ..addListener(_onTick);
    _lastFrame = DateTime.now();
    _ticker.repeat(min: 0, max: 1, period: const Duration(seconds: 1));
  }

  void _onTick() {
    final now = DateTime.now();
    final dt = now.difference(_lastFrame).inMicroseconds / 1000000.0;
    _lastFrame = now;
    if (widget.controller.trauma > 0) {
      widget.controller.update(dt);
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.reduceMotion) {
      return widget.child;
    }

    return AnimatedBuilder(
      animation: widget.controller,
      builder: (context, child) {
        final offset = widget.controller.currentOffset;
        final angle = widget.controller.currentAngleRadians;

        if (offset == Offset.zero && angle == 0.0) {
          return child!;
        }

        return Transform.translate(
          offset: offset,
          child: Transform.rotate(
            angle: angle,
            alignment: Alignment.center,
            child: child,
          ),
        );
      },
      child: widget.child,
    );
  }
}
