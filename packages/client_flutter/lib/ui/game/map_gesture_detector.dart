import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/map_viewport.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Wraps the interactive map viewport with pointer and touch hit-testing,
/// hover tracking, and tactical selection/attack gestures (Ticket 04.5).
class MapGestureDetector extends StatelessWidget {
  const MapGestureDetector({
    required this.child,
    required this.state,
    required this.pathBuilder,
    required this.viewport,
    required this.onSelectTerritory,
    required this.onHoverTerritory,
    super.key,
    this.selectedTerritoryId,
    this.hoveredTerritoryId,
    this.onAttack,
    this.confirmAttacks = false,
  });

  final Widget child;
  final GameState state;
  final TerritoryPathBuilder pathBuilder;
  final MapViewport viewport;
  final int? selectedTerritoryId;
  final int? hoveredTerritoryId;
  final ValueChanged<int?> onSelectTerritory;
  final ValueChanged<int?> onHoverTerritory;
  final void Function(int fromId, int toId)? onAttack;
  final bool confirmAttacks;

  /// Performs coordinate translation and hit-testing against territory geometries.
  ///
  /// First checks exact polygon containment via [Path.contains]. If no polygon
  /// contains the point, falls back to the nearest territory centroid within
  /// a 14 dp touch slop radius (DS §2.2 / mobile fat-finger tolerance).
  int? hitTest(Offset screenPosition) {
    if (state.territories.isEmpty) return null;

    final Offset worldPos = viewport.screenToWorld(screenPosition);

    // 1. Exact polygon hit-testing
    for (final Territory t in state.territories) {
      final Path path = pathBuilder.pathOf(t.id);
      if (path.contains(worldPos)) {
        return t.id;
      }
    }

    // 2. Touch slop / fat-finger fallback (within 14 dp on screen)
    const double maxScreenSlop = 14.0;
    int? nearestId;
    double minScreenDist = double.infinity;

    for (final Territory t in state.territories) {
      final Offset centroid = pathBuilder.centroidOf(t.id);
      final double worldDist = (worldPos - centroid).distance;
      final double screenDist = worldDist * viewport.scale;

      if (screenDist <= maxScreenSlop && screenDist < minScreenDist) {
        minScreenDist = screenDist;
        nearestId = t.id;
      }
    }

    return nearestId;
  }

  /// Determines if a territory can receive pointer interaction in the current state.
  bool isActionable(int territoryId) {
    final Territory? t = state.territories
        .where((Territory item) => item.id == territoryId)
        .firstOrNull;
    if (t == null) return false;

    // 1. When no territory is selected: can select own territories with dice > 1
    if (selectedTerritoryId == null) {
      return t.ownerIndex == state.currentPlayerIndex && t.diceCount > 1;
    }

    // 2. When a territory is selected:
    if (t.id == selectedTerritoryId) return true; // Can deselect

    final Territory? selected = state.territories
        .where((Territory item) => item.id == selectedTerritoryId)
        .firstOrNull;
    if (selected == null) return false;

    // Can switch selection to another owned territory with dice > 1
    if (t.ownerIndex == state.currentPlayerIndex && t.diceCount > 1) {
      return true;
    }

    // Can attack neighboring enemy territory
    if (selected.neighbors.contains(t.id) &&
        t.ownerIndex != state.currentPlayerIndex) {
      return true;
    }

    return false;
  }

  void _handleTap(Offset localPosition) {
    final int? hitId = hitTest(localPosition);

    if (hitId == null) {
      // Tap on empty board deselects
      onSelectTerritory(null);
      onHoverTerritory(null);
      return;
    }

    final Territory? hit = state.territories
        .where((Territory t) => t.id == hitId)
        .firstOrNull;
    if (hit == null) return;

    if (selectedTerritoryId == null) {
      // Nothing selected: tap selects owned territory with dice > 1
      if (hit.ownerIndex == state.currentPlayerIndex && hit.diceCount > 1) {
        onSelectTerritory(hit.id);
      }
    } else {
      // A territory is already selected
      if (hit.id == selectedTerritoryId) {
        // Tapping the selected territory deselects it
        onSelectTerritory(null);
        onHoverTerritory(null);
      } else if (hit.ownerIndex == state.currentPlayerIndex) {
        // Tapping another owned territory switches selection (if dice > 1) or deselects
        if (hit.diceCount > 1) {
          onSelectTerritory(hit.id);
        } else {
          onSelectTerritory(null);
        }
        onHoverTerritory(null);
      } else {
        // Tapping an enemy or neutral territory
        final Territory? source = state.territories
            .where((Territory t) => t.id == selectedTerritoryId)
            .firstOrNull;

        if (source != null && source.neighbors.contains(hit.id)) {
          // Valid attack target!
          if (!confirmAttacks) {
            // Direct attack on desktop/mouse
            onAttack?.call(selectedTerritoryId!, hit.id);
          } else {
            // Mobile confirm flow: first tap previews odds, second tap launches attack
            if (hoveredTerritoryId == hit.id) {
              onAttack?.call(selectedTerritoryId!, hit.id);
            } else {
              onHoverTerritory(hit.id);
            }
          }
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool actionable =
        hoveredTerritoryId != null && isActionable(hoveredTerritoryId!);

    return MouseRegion(
      cursor: actionable ? SystemMouseCursors.click : SystemMouseCursors.basic,
      onHover: (PointerHoverEvent event) {
        final int? hitId = hitTest(event.localPosition);
        if (hitId != hoveredTerritoryId) {
          onHoverTerritory(hitId);
        }
      },
      onExit: (PointerExitEvent event) {
        if (hoveredTerritoryId != null) {
          onHoverTerritory(null);
        }
      },
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapUp: (TapUpDetails details) {
          _handleTap(details.localPosition);
        },
        child: child,
      ),
    );
  }
}
