import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../battle/battle_stage.dart';
import '../theme/graphics_tier.dart';
import '../theme/palette.dart';
import '../theme/tokens.dart';

/// Single pseudo-3D tumbling ceramic die animation (Ticket 06.2, DS §7).
class DiceRollAnimation extends StatefulWidget {
  const DiceRollAnimation({
    required this.dieIndex,
    required this.targetValue,
    required this.ramp,
    this.seed = 0,
    this.size = 28.0,
    this.timeScale = 1.0,
    this.motionScale = 1.0,
    this.reduceMotion = false,
    this.tier = GraphicsTier.full,
    this.onImpact,
    this.onSettle,
    super.key,
  });

  final int dieIndex;
  final int targetValue;
  final PlayerRamp ramp;
  final int seed;
  final double size;
  final double timeScale;
  final double motionScale;
  final bool reduceMotion;
  final GraphicsTier tier;
  final void Function(double velocity)? onImpact;
  final VoidCallback? onSettle;

  @override
  State<DiceRollAnimation> createState() => DiceRollAnimationState();
}

class DiceRollAnimationState extends State<DiceRollAnimation>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final math.Random _random;

  // Initial trajectory parameters seeded deterministically
  late final double _initLateralX;
  late final double _initAngularVx;
  late final double _initAngularVy;
  late final double _initAngularVz;

  bool _isSettled = false;
  int _visibleFace = 1;
  int? _settledValue;
  Completer<void>? _settleCompleter;

  @override
  void initState() {
    super.initState();
    final combinedSeed = (widget.seed ^ (widget.dieIndex * 31)) & 0x7FFFFFFF;
    _random = math.Random(combinedSeed);

    _initLateralX = (_random.nextDouble() * 24.0) - 12.0; // ±12 dp
    _initAngularVx = (_random.nextDouble() * 8.0) - 4.0;
    _initAngularVy = (_random.nextDouble() * 8.0) - 4.0;
    _initAngularVz = (_random.nextDouble() * 6.0) - 3.0;

    _visibleFace = (_random.nextInt(6)) + 1;
    _settledValue = widget.targetValue;

    final Duration baseDuration = Duration(
      milliseconds: (360 * widget.motionScale / widget.timeScale).clamp(60, 2000).toInt(),
    );

    _controller = AnimationController(vsync: this, duration: baseDuration);

    if (widget.motionScale <= 0.001 || widget.reduceMotion) {
      _isSettled = true;
      _visibleFace = widget.targetValue;
      widget.onSettle?.call();
    } else {
      _controller.addListener(_onFrame);
      _controller.forward().then((_) {
        if (mounted) {
          _settleInternal(widget.targetValue);
        }
      });
    }
  }

  void _onFrame() {
    final t = _controller.value;
    // Swap visible face periodically during tumble
    if (!_isSettled && t < 0.8) {
      final step = (t * 8).floor();
      final face = ((step + widget.dieIndex) % 6) + 1;
      if (face != _visibleFace) {
        setState(() => _visibleFace = face);
      }
    }

    // Floor impact trigger at bounce apex
    if (t > 0.65 && t < 0.75) {
      widget.onImpact?.call(0.6);
    }
  }

  /// Manually settle the die onto a specific rolled value.
  Future<void> settle(int value, {double timeScale = 1.0}) {
    if (_isSettled && _settledValue == value) {
      return Future.value();
    }
    _settleCompleter = Completer<void>();
    _settleInternal(value);
    return _settleCompleter!.future;
  }

  void _settleInternal(int value) {
    if (!mounted) return;
    setState(() {
      _isSettled = true;
      _visibleFace = value;
      _settledValue = value;
    });
    widget.onImpact?.call(1.0);
    widget.onSettle?.call();
    if (_settleCompleter != null && !_settleCompleter!.isCompleted) {
      _settleCompleter!.complete();
    }
  }

  @override
  void dispose() {
    _controller.removeListener(_onFrame);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_isSettled || widget.reduceMotion || widget.motionScale <= 0.001) {
      return CeramicDieWidget(
        pip: _visibleFace,
        ramp: widget.ramp,
        size: widget.size,
      );
    }

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        final t = _controller.value;
        // Bounce curve (starts 40dp above, 2 bounces)
        final yOffset = -40.0 * (1.0 - t) * (1.0 - t) + math.sin(t * math.pi * 2.5).abs() * 8.0 * (1.0 - t);
        final xOffset = _initLateralX * (1.0 - t);

        final rx = _initAngularVx * (1.0 - t) * math.pi;
        final ry = _initAngularVy * (1.0 - t) * math.pi;
        final rz = _initAngularVz * (1.0 - t) * math.pi;

        final isLite = widget.tier == GraphicsTier.lite;
        final transform = Matrix4.identity();

        if (isLite) {
          transform
            ..translateByDouble(xOffset, yOffset, 0.0, 1.0)
            ..rotateZ(rz * 0.4);
        } else {
          transform
            ..setEntry(3, 2, 0.002)
            ..translateByDouble(xOffset, yOffset, 0.0, 1.0)
            ..rotateX(rx)
            ..rotateY(ry)
            ..rotateZ(rz);
        }

        return Transform(
          alignment: Alignment.center,
          transform: transform,
          child: CeramicDieWidget(
            pip: _visibleFace,
            ramp: widget.ramp,
            size: widget.size,
          ),
        );
      },
    );
  }
}

/// Container tray of up to 10 tumbling ceramic dice for duels and battle stages.
class DiceTray extends StatelessWidget {
  const DiceTray({
    required this.diceValues,
    required this.ramp,
    this.seed = 0,
    this.dieSize = 28.0,
    this.timeScale = 1.0,
    this.motionScale = 1.0,
    this.reduceMotion = false,
    this.tier = GraphicsTier.full,
    this.onDieImpact,
    this.onDieSettle,
    super.key,
  });

  final List<int> diceValues;
  final PlayerRamp ramp;
  final int seed;
  final double dieSize;
  final double timeScale;
  final double motionScale;
  final bool reduceMotion;
  final GraphicsTier tier;
  final void Function(int index, double velocity)? onDieImpact;
  final void Function(int index)? onDieSettle;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: Space.xs,
      runSpacing: Space.xs,
      alignment: WrapAlignment.center,
      children: <Widget>[
        for (int i = 0; i < diceValues.length; i++)
          DiceRollAnimation(
            key: ValueKey('die_${seed}_$i'),
            dieIndex: i,
            targetValue: diceValues[i],
            ramp: ramp,
            seed: seed,
            size: dieSize,
            timeScale: timeScale,
            motionScale: motionScale,
            reduceMotion: reduceMotion,
            tier: tier,
            onImpact: (vel) => onDieImpact?.call(i, vel),
            onSettle: () => onDieSettle?.call(i),
          ),
      ],
    );
  }
}
