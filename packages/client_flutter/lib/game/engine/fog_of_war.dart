import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Returns the set of territory IDs visible to [playerId].
///
/// A territory is visible if:
/// - It is owned by [playerId]
/// - It is adjacent to any territory owned by [playerId]
Set<int> getVisibleTerritories(GameState state, int playerId) {
  final Set<int> visible = <int>{};

  for (final Territory territory in state.territories) {
    if (territory.ownerIndex == playerId) {
      visible.add(territory.id);
      for (final int neighborId in territory.neighbors) {
        visible.add(neighborId);
      }
    }
  }

  return visible;
}

/// Checks if [territoryId] is visible to [playerId].
bool isVisible(GameState state, int playerId, int territoryId) {
  if (territoryId < 0 || territoryId >= state.territories.length) return false;
  final Territory territory = state.territories[territoryId];
  if (territory.ownerIndex == playerId) return true;

  for (final Territory t in state.territories) {
    if (t.ownerIndex == playerId && t.neighbors.contains(territoryId)) {
      return true;
    }
  }

  return false;
}

/// Fog of War visibility calculator and state masker.
class FogOfWar {
  const FogOfWar._();

  /// Computes the set of visible territory IDs for [playerIndex].
  static Set<int> computeVisibleTerritoryIds(
    GameState state,
    int playerIndex,
  ) =>
      getVisibleTerritories(state, playerIndex);

  /// Returns a masked copy of [state] where territories outside [playerIndex]'s
  /// visibility set have obscured dice counts (`diceCount = 0`), owner identities
  /// (`ownerIndex = -1`), and power-ups (`powerUp = null`).
  static GameState filterStateForPlayer(GameState state, int playerIndex) {
    final Set<int> visibleIds = computeVisibleTerritoryIds(state, playerIndex);
    final List<Territory> maskedTerritories = <Territory>[
      for (final Territory t in state.territories)
        if (visibleIds.contains(t.id))
          t.copyWith()
        else
          t.copyWith(
            ownerIndex: -1,
            diceCount: 0,
            powerUp: null,
          ),
    ];

    return state.copyWith(territories: maskedTerritories);
  }
}
