import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

enum ButtonVariant {
  primary,
  secondary,
  ghost,
  danger,
}

/// Tactile push-button with physics-driven spring press feedback (Ticket 05.1, DS §5).
class TactileButton extends StatefulWidget {
  const TactileButton({
    required this.label,
    super.key,
    this.onPressed,
    this.variant = ButtonVariant.secondary,
    this.playerColor,
    this.leading,
    this.trailing,
    this.padding,
    this.enabled = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final ButtonVariant variant;
  final Color? playerColor;
  final Widget? leading;
  final Widget? trailing;
  final EdgeInsetsGeometry? padding;
  final bool enabled;

  @override
  State<TactileButton> createState() => _TactileButtonState();
}

class _TactileButtonState extends State<TactileButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _press =
      AnimationController.unbounded(vsync: this);
  bool _hover = false;
  bool _focused = false;

  @override
  void dispose() {
    _press.dispose();
    super.dispose();
  }

  void _animateTo(double target) {
    if (!widget.enabled) return;
    final SpringSimulation sim = SpringSimulation(
      Springs.snappy,
      _press.value,
      target,
      _press.velocity,
    );
    _press.animateWith(sim);
  }

  BoxDecoration _buildDecoration(double pressProgress) {
    if (!widget.enabled) {
      return BoxDecoration(
        color: Palette.surfaceRaised.withValues(alpha: 0.40),
        borderRadius: BorderRadius.circular(Radii.m),
        border: Border.all(color: const Color(0x1AFFFFFF), width: 1.0),
      );
    }

    final Color accent = widget.playerColor ?? Palette.accent;
    List<Color> gradientColors;
    Color borderColor;

    switch (widget.variant) {
      case ButtonVariant.primary:
        gradientColors = <Color>[
          accent,
          Color.lerp(accent, Palette.board, 0.35)!,
        ];
        borderColor = accent.withValues(alpha: 0.50);
      case ButtonVariant.danger:
        gradientColors = <Color>[
          Palette.defeat,
          Color.lerp(Palette.defeat, Palette.board, 0.45)!,
        ];
        borderColor = Palette.defeat.withValues(alpha: 0.60);
      case ButtonVariant.ghost:
        gradientColors = <Color>[
          Palette.surface.withValues(alpha: 0.45),
          Palette.surfaceRaised.withValues(alpha: 0.25),
        ];
        borderColor = const Color(0x1AFFFFFF);
      case ButtonVariant.secondary:
        gradientColors = const <Color>[
          Palette.surfaceHigh,
          Palette.surfaceRaised,
        ];
        borderColor = const Color(0x26FFFFFF);
    }

    final List<BoxShadow> shadows = Elevation.lerp(
      _hover ? Elevation.e3 : Elevation.e2,
      Elevation.e1,
      pressProgress,
    );

    return BoxDecoration(
      borderRadius: BorderRadius.circular(Radii.m),
      gradient: LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: gradientColors,
      ),
      border: Border.all(
        color: _focused ? Palette.accent : borderColor,
        width: _focused ? 2.0 : 1.0,
      ),
      boxShadow: shadows,
    );
  }

  Color _textColor() {
    if (!widget.enabled) return Palette.textTertiary;
    switch (widget.variant) {
      case ButtonVariant.primary:
        return Palette.ink; // AAA contrast on bright player/accent color
      case ButtonVariant.danger:
        return Palette.textPrimary;
      case ButtonVariant.ghost:
      case ButtonVariant.secondary:
        return Palette.textPrimary;
    }
  }

  @override
  Widget build(BuildContext context) {
    return FocusableActionDetector(
      enabled: widget.enabled,
      onShowFocusHighlight: (bool focus) => setState(() => _focused = focus),
      child: MouseRegion(
        cursor: widget.enabled
            ? SystemMouseCursors.click
            : SystemMouseCursors.basic,
        onEnter: (_) {
          if (widget.enabled) setState(() => _hover = true);
        },
        onExit: (_) {
          if (widget.enabled) setState(() => _hover = false);
        },
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) {
            _animateTo(1.0);
            HapticFeedback.lightImpact();
          },
          onTapUp: (_) {
            _animateTo(0.0);
            if (widget.enabled) {
              widget.onPressed?.call();
            }
          },
          onTapCancel: () => _animateTo(0.0),
          child: AnimatedBuilder(
            animation: _press,
            builder: (BuildContext context, Widget? child) {
              final double p = _press.value.clamp(0.0, 1.0);
              // Pushed into the table by +2.5 dp on press, lifted by -1.0 dp on hover
              final double translateY = 2.5 * p - (_hover ? 1.0 : 0.0);

              return Transform.translate(
                offset: Offset(0, translateY),
                child: DecoratedBox(
                  decoration: _buildDecoration(p),
                  child: child,
                ),
              );
            },
            child: Padding(
              padding: widget.padding ??
                  const EdgeInsets.symmetric(horizontal: 20.0, vertical: 12.0),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  if (widget.leading != null) ...<Widget>[
                    widget.leading!,
                    const SizedBox(width: Space.s),
                  ],
                  Flexible(
                    child: Text(
                      widget.label,
                      style: AppType.label.copyWith(color: _textColor()),
                      overflow: TextOverflow.ellipsis,
                      maxLines: 1,
                    ),
                  ),
                  if (widget.trailing != null) ...<Widget>[
                    const SizedBox(width: Space.s),
                    widget.trailing!,
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
