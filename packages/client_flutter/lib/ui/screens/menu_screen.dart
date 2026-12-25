import 'package:client_flutter/ui/screens/menu/living_board_backdrop.dart';
import 'package:client_flutter/ui/screens/menu/rules_dialog.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Main Menu Screen with living war table backdrop and tactile glass controls (Ticket 05.2).
class MenuScreen extends StatefulWidget {
  const MenuScreen({
    super.key,
    this.onPlay,
    this.onOnline,
    this.onSettings,
  });

  final VoidCallback? onPlay;
  final VoidCallback? onOnline;
  final VoidCallback? onSettings;

  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _staggerController;

  static const String _title = 'DICE WARS';

  @override
  void initState() {
    super.initState();
    _staggerController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..forward();
  }

  @override
  void dispose() {
    _staggerController.dispose();
    super.dispose();
  }

  void _showRulesDialog() {
    showDialog<void>(
      context: context,
      barrierColor: const Color(0x990A0D13),
      builder: (BuildContext context) => const RulesDialog(),
    );
  }

  void _showSettingsPlaceholder() {
    if (widget.onSettings != null) {
      widget.onSettings!();
      return;
    }
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (BuildContext context) {
        return GlassPanel(
          radius: Radii.xl,
          padding: const EdgeInsets.all(Space.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              const Text('Settings', style: AppType.titleM),
              const SizedBox(height: Space.m),
              const Text(
                'Audio, Haptics, and Graphics preferences can be tuned in the upcoming Settings sheet.',
                style: AppType.body,
              ),
              const SizedBox(height: Space.l),
              TactileButton(
                label: 'Close',
                onPressed: () => Navigator.of(context).pop(),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Palette.board,
      body: Stack(
        fit: StackFit.expand,
        children: <Widget>[
          // Living backdrop
          const Positioned.fill(
            child: LivingBoardBackdrop(),
          ),

          // Menu foreground content
          SafeArea(
            child: LayoutBuilder(
              builder: (BuildContext context, BoxConstraints constraints) {
                final bool isLandscape = constraints.maxWidth > 720;

                return Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: Space.xl,
                    vertical: Space.l,
                  ),
                  child: Flex(
                    direction: isLandscape ? Axis.horizontal : Axis.vertical,
                    crossAxisAlignment: isLandscape
                        ? CrossAxisAlignment.center
                        : CrossAxisAlignment.start,
                    mainAxisAlignment: isLandscape
                        ? MainAxisAlignment.start
                        : MainAxisAlignment.spaceBetween,
                    children: <Widget>[
                      // Left / Top Column: Title and Menu Buttons
                      ConstrainedBox(
                        constraints: BoxConstraints(
                          maxWidth: isLandscape ? 380.0 : double.infinity,
                        ),
                        child: GlassPanel(
                          padding: const EdgeInsets.all(Space.xl),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              // Animated Staggered Title
                              Wrap(
                                children: List<Widget>.generate(_title.length, (int i) {
                                  final double start = (i * 0.04).clamp(0.0, 0.6);
                                  final double end = (start + 0.35).clamp(0.0, 1.0);
                                  final Animation<double> letterAnim = CurvedAnimation(
                                    parent: _staggerController,
                                    curve: Interval(start, end, curve: AppCurves.pop),
                                  );

                                  return AnimatedBuilder(
                                    animation: letterAnim,
                                    builder: (BuildContext context, Widget? child) {
                                      final double p = letterAnim.value;
                                      return Transform.translate(
                                        offset: Offset(0, (1.0 - p) * -20.0),
                                        child: Opacity(
                                          opacity: p.clamp(0.0, 1.0),
                                          child: child,
                                        ),
                                      );
                                    },
                                    child: Text(
                                      _title[i],
                                      style: AppType.displayL.copyWith(
                                        fontSize: isLandscape ? 38.0 : 32.0,
                                        color: Palette.textPrimary,
                                      ),
                                    ),
                                  );
                                }),
                              ),
                              const SizedBox(height: Space.xxs),
                              Text(
                                'tactical dice conquest',
                                style: AppType.caption.copyWith(
                                  color: Palette.textSecondary,
                                  letterSpacing: 1.2,
                                ),
                              ),
                              const SizedBox(height: Space.xl),

                              // Play Button
                              TactileButton(
                                label: '▶ Play Match',
                                variant: ButtonVariant.primary,
                                playerColor: PlayerPalette.ramps[0].base,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: Space.l,
                                  vertical: Space.m,
                                ),
                                onPressed: widget.onPlay,
                              ),
                              const SizedBox(height: Space.m),

                              // Online Multiplayer Button
                              if (widget.onOnline != null)
                                TactileButton(
                                  key: const Key('menu_online_btn'),
                                  label: 'Online Multiplayer',
                                  variant: ButtonVariant.secondary,
                                  onPressed: widget.onOnline,
                                )
                              else
                                Row(
                                  children: <Widget>[
                                    Expanded(
                                      child: TactileButton(
                                        label: 'Online Multiplayer',
                                        variant: ButtonVariant.secondary,
                                        enabled: false,
                                        onPressed: () {},
                                      ),
                                    ),
                                    const SizedBox(width: Space.s),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: Space.s,
                                        vertical: Space.xs,
                                      ),
                                      decoration: BoxDecoration(
                                        color: Palette.surfaceHigh,
                                        borderRadius: BorderRadius.circular(Radii.chip),
                                        border: Border.all(
                                          color: const Color(0x33FFFFFF),
                                          width: 1.0,
                                        ),
                                      ),
                                      child: Text(
                                        'Soon',
                                        style: AppType.caption.copyWith(
                                          color: Palette.textTertiary,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              const SizedBox(height: Space.m),

                              // How to Play
                              TactileButton(
                                label: 'How to Play',
                                variant: ButtonVariant.secondary,
                                onPressed: _showRulesDialog,
                              ),
                              const SizedBox(height: Space.m),

                              // Settings
                              TactileButton(
                                label: 'Settings',
                                variant: ButtonVariant.ghost,
                                onPressed: _showSettingsPlaceholder,
                              ),
                            ],
                          ),
                        ),
                      ),

                      // Version / Build info (bottom-right)
                      Align(
                        alignment: isLandscape ? Alignment.bottomRight : Alignment.center,
                        child: Text(
                          'v2.7.5 • Build 908',
                          style: AppType.caption.copyWith(color: Palette.textTertiary),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
