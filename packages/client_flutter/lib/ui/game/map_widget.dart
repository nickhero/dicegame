import 'dart:ui' as ui;
import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/engine/fog_of_war.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/animations/board_juice_director.dart';
import 'package:client_flutter/ui/animations/screen_impact.dart';
import 'package:client_flutter/ui/game/map_gesture_detector.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/board_background_painter.dart';
import 'package:client_flutter/ui/game/painters/dice_sprite_atlas.dart';
import 'package:client_flutter/ui/game/painters/dice_stack_painter.dart';
import 'package:client_flutter/ui/game/painters/highlight_painter.dart';
import 'package:client_flutter/ui/game/painters/map_painter.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:client_flutter/ui/game/shaders/fog_mask_builder.dart';
import 'package:client_flutter/ui/game/widgets/win_odds_pill.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:flutter/widgets.dart';

/// The interactive tactical map view for DiceWars (Ticket 04.6, DS §1, §2).
///
/// Integrates:
/// - L0: Slate board with radial vignette ([BoardBackgroundPainter])
/// - L1–L7: Physical beveled territory tiles ([MapPainter])
/// - Dice: Ceramic isometric cubes in 2×4 layout ([DiceStackPainter])
/// - L8: Interactive highlights, light sweep, and win-odds ([HighlightPainter])
/// - Pointer and touch hit-testing ([MapGestureDetector])
/// - Tactical win-odds floating preview pill ([WinOddsPill])
class MapWidget extends StatefulWidget {
  const MapWidget({
    required this.state,
    super.key,
    this.controller,
    this.onSelectTerritory,
    this.onAttack,
    this.occlusion = EdgeInsets.zero,
    this.confirmAttacks = false,
    this.showDiceCounts = true,
    this.lite = false,
    this.visibleTerritoryIds,
    this.juiceDirector,
    this.traumaController,
    this.reduceMotion = false,
  });

  final GameState state;
  final GameController? controller;
  final ValueChanged<int?>? onSelectTerritory;
  final void Function(int fromId, int toId)? onAttack;
  final EdgeInsets occlusion;
  final bool confirmAttacks;
  final bool showDiceCounts;
  final bool lite;
  final Set<int>? visibleTerritoryIds;
  final BoardJuiceDirector? juiceDirector;
  final TraumaController? traumaController;
  final bool reduceMotion;

  @override
  State<MapWidget> createState() => _MapWidgetState();
}

class _MapWidgetState extends State<MapWidget>
    with SingleTickerProviderStateMixin {
  late final AnimationController _tickerController;
  late final TraumaController _localTrauma;
  FogMaskBuilder? _fogMaskBuilder;
  int? _hoveredTerritoryId;

  // Cached sprite atlas across rebuilds
  static DiceSpriteAtlas? _cachedAtlas;
  static double? _cachedDpr;
  static bool? _cachedLite;

  static DiceSpriteAtlas _getAtlas(double dpr, bool lite) {
    if (_cachedAtlas != null && _cachedDpr == dpr && _cachedLite == lite) {
      return _cachedAtlas!;
    }
    _cachedDpr = dpr;
    _cachedLite = lite;
    _cachedAtlas = DiceSpriteAtlas.bakeSync(dpr, lite: lite);
    return _cachedAtlas!;
  }

  @override
  void initState() {
    super.initState();
    _localTrauma = TraumaController();
    _tickerController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 3),
    )..repeat();
  }

  @override
  void dispose() {
    _fogMaskBuilder?.dispose();
    _tickerController.dispose();
    super.dispose();
  }

  void _handleSelectTerritory(int? territoryId) {
    if (widget.controller != null) {
      if (territoryId != null) {
        widget.controller!.selectTerritory(territoryId);
      } else {
        // Deselect if already selected
        if (widget.state.selectedTerritoryId != null) {
          widget.controller!.selectTerritory(widget.state.selectedTerritoryId!);
        }
      }
    } else {
      widget.onSelectTerritory?.call(territoryId);
    }
  }

  void _handleAttack(int fromId, int toId) {
    if (widget.controller != null) {
      widget.controller!.executeAttack(fromId, toId);
    } else {
      widget.onAttack?.call(fromId, toId);
    }
  }

  @override
  Widget build(BuildContext context) {
    final double dpr = MediaQuery.maybeDevicePixelRatioOf(context) ?? 1.0;
    final DiceSpriteAtlas atlas = _getAtlas(dpr, widget.lite);

    final int? selectedId = widget.state.selectedTerritoryId;
    final Set<int> highlightedTargets = widget.state.highlightedTargetIds;

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final Size size = Size(constraints.maxWidth, constraints.maxHeight);
        if (size.width <= 0 || size.height <= 0) {
          return const SizedBox.shrink();
        }

        final TerritoryPathBuilder pathBuilder = TerritoryPathBuilder(
          territories: widget.state.territories,
        );

        final MapViewport viewport = MapViewport.fit(
          canvasSize: size,
          mapBounds: pathBuilder.mapBounds,
          occlusion: widget.occlusion,
        );

        // Win-odds calculation for previewed target
        double? winOdds;
        Offset? pillPosition;
        Territory? sourceTerritory;
        Territory? targetTerritory;

        if (selectedId != null &&
            _hoveredTerritoryId != null &&
            highlightedTargets.contains(_hoveredTerritoryId)) {
          sourceTerritory = widget.state.territories
              .where((Territory t) => t.id == selectedId)
              .firstOrNull;
          targetTerritory = widget.state.territories
              .where((Territory t) => t.id == _hoveredTerritoryId)
              .firstOrNull;

          if (sourceTerritory != null && targetTerritory != null) {
            winOdds = estimateWinProbability(
              sourceTerritory.diceCount,
              targetTerritory.diceCount,
              attackerPowerUp: sourceTerritory.powerUp,
              defenderPowerUp: targetTerritory.powerUp,
            );

            final Offset c1 = pathBuilder.centroidOf(selectedId);
            final Offset c2 = pathBuilder.centroidOf(_hoveredTerritoryId!);
            final Offset midWorld = Offset((c1.dx + c2.dx) / 2, (c1.dy + c2.dy) / 2);
            pillPosition = viewport.worldToScreen(midWorld);
          }
        }

        return MapGestureDetector(
          state: widget.state,
          pathBuilder: pathBuilder,
          viewport: viewport,
          selectedTerritoryId: selectedId,
          hoveredTerritoryId: _hoveredTerritoryId,
          confirmAttacks: widget.confirmAttacks,
          onSelectTerritory: _handleSelectTerritory,
          onHoverTerritory: (int? id) {
            setState(() {
              _hoveredTerritoryId = id;
            });
          },
          onAttack: _handleAttack,
          child: AnimatedBuilder(
            animation: _tickerController,
            builder: (BuildContext context, Widget? child) {
              final double animTime =
                  _tickerController.value * _tickerController.duration!.inSeconds;
              final double pulsePhase = _tickerController.value;

              final TraumaController effectiveTrauma = widget.traumaController ??
                  widget.juiceDirector?.trauma ??
                  _localTrauma;

              final Set<int>? effectiveVisibleIds = widget.visibleTerritoryIds ??
                  (widget.state.config.fogOfWar
                      ? FogOfWar.computeVisibleTerritoryIds(widget.state, widget.state.currentPlayerIndex)
                      : null);

              _fogMaskBuilder ??= FogMaskBuilder(pathBuilder: pathBuilder);
              ui.Image? fogMaskImage;
              if (effectiveVisibleIds != null) {
                fogMaskImage = _fogMaskBuilder!.buildMask(
                  visibleTerritoryIds: effectiveVisibleIds,
                  allTerritoryIds: widget.state.territories.map((Territory t) => t.id).toList(),
                  size: viewport.canvasSize,
                  viewport: viewport,
                );
              }

              return ScreenImpact(
                controller: effectiveTrauma,
                reduceMotion: widget.reduceMotion,
                child: Stack(
                  fit: StackFit.expand,
                  children: <Widget>[
                    // L0: Dark slate board background
                    const CustomPaint(
                      painter: BoardBackgroundPainter(),
                    ),

                    // L1–L7: Physical territory tiles (cached ui.Picture)
                    RepaintBoundary(
                      child: CustomPaint(
                        painter: MapPainter(
                          pathBuilder: pathBuilder,
                          viewport: viewport,
                          state: widget.state,
                          isLiteTier: widget.lite,
                          visibleTerritoryIds: effectiveVisibleIds,
                          fogMaskImage: fogMaskImage,
                          animationTime: animTime,
                        ),
                      ),
                    ),

                    // Dice stacks and count/power-up badges
                    RepaintBoundary(
                      child: CustomPaint(
                        painter: DiceStackPainter(
                          state: widget.state,
                          pathBuilder: pathBuilder,
                          viewport: viewport,
                          atlas: atlas,
                          animationTime: animTime,
                          humanPlayerIndex: widget.state.currentPlayerIndex,
                          showDiceCounts: widget.showDiceCounts,
                          lite: widget.lite,
                        ),
                      ),
                    ),

                    // L8: Dynamic highlights & tactical border projections
                    CustomPaint(
                      painter: HighlightPainter(
                        pathBuilder: pathBuilder,
                        viewport: viewport,
                        state: widget.state,
                        selectedTerritoryId: selectedId,
                        highlightedTargetIds: highlightedTargets,
                        hoveredTerritoryId: _hoveredTerritoryId,
                        pulsePhase: pulsePhase,
                        hoveredWinOdds: winOdds,
                      ),
                    ),

                    // Board juice overlays (conquest wipe, dice hop, rain, particles)
                    if (widget.juiceDirector != null)
                      CustomPaint(
                        painter: _JuiceOverlayPainter(director: widget.juiceDirector!),
                      ),

                    // Floating WinOddsPill
                    if (winOdds != null &&
                        pillPosition != null &&
                        sourceTerritory != null &&
                        targetTerritory != null)
                      Positioned(
                        left: pillPosition.dx - 45.0,
                        top: pillPosition.dy - 16.0,
                        child: IgnorePointer(
                          child: WinOddsPill(
                            winProbability: winOdds,
                            attackerSigil: PlayerPalette.forPlayer(
                              sourceTerritory.ownerIndex,
                            ).sigilChar,
                            defenderSigil: PlayerPalette.forPlayer(
                              targetTerritory.ownerIndex,
                            ).sigilChar,
                            attackerPowerUp: sourceTerritory.powerUp,
                            defenderPowerUp: targetTerritory.powerUp,
                          ),
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class _JuiceOverlayPainter extends CustomPainter {
  _JuiceOverlayPainter({required this.director}) : super(repaint: director);
  final BoardJuiceDirector director;

  @override
  void paint(Canvas canvas, Size size) {
    director.paintOverlays(canvas);
  }

  @override
  bool shouldRepaint(_JuiceOverlayPainter oldDelegate) => true;
}
