import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';

export 'package:client_flutter/game/engine/game_rules.dart'
    show PowerUpSpawnInfo, spawnPowerUp;
export 'package:client_flutter/game/models/enums.dart' show PowerUpType;

/// Metadata describing a tactical power-up.
class PowerUp {
  const PowerUp({
    required this.type,
    required this.label,
    required this.description,
  });

  final PowerUpType type;
  final String label;
  final String description;
}

/// Registry of all power-up definitions matching `@dicewars/shared`.
const Map<PowerUpType, PowerUp> powerUps = <PowerUpType, PowerUp>{
  PowerUpType.shield: PowerUp(
    type: PowerUpType.shield,
    label: 'Shield',
    description:
        'Adds +3 to defender total when this territory is attacked',
  ),
  PowerUpType.charge: PowerUp(
    type: PowerUpType.charge,
    label: 'Charge',
    description: 'Rolls +2 extra dice when attacking from this territory',
  ),
  PowerUpType.fortify: PowerUp(
    type: PowerUpType.fortify,
    label: 'Fortify',
    description:
        'Move up to 3 dice from this territory to an adjacent owned territory',
  ),
  PowerUpType.reinforce: PowerUp(
    type: PowerUpType.reinforce,
    label: 'Reinforce',
    description: 'Add 2 dice to this territory (up to max)',
  ),
};

/// Ordered list of all power-up types.
const List<PowerUpType> allPowerUpTypes = <PowerUpType>[
  PowerUpType.shield,
  PowerUpType.charge,
  PowerUpType.fortify,
  PowerUpType.reinforce,
];

/// Alias for [spawnPowerUp] matching Ticket 02.3 signature.
PowerUpSpawnInfo? spawnPowerUps(GameState state, SeededRandom random) =>
    spawnPowerUp(state, random);

/// Fortify: move up to 3 dice from one owned territory to an adjacent owned territory.
/// The source territory must have the [PowerUpType.fortify] power-up. Consumes the power-up.
/// Returns `true` if the action was successful.
bool useFortify(
  int fromId,
  int toId,
  int diceCount,
  GameState state,
) {
  if (fromId < 0 ||
      fromId >= state.territories.length ||
      toId < 0 ||
      toId >= state.territories.length) {
    return false;
  }

  final Territory from = state.territories[fromId];
  final Territory to = state.territories[toId];

  if (from.powerUp != PowerUpType.fortify) return false;
  if (from.ownerIndex != to.ownerIndex) return false;
  if (!from.hasNeighbor(toId)) return false;
  if (diceCount < 1 || diceCount > 3) return false;
  if (from.diceCount - diceCount < 1) return false;
  if (to.diceCount + diceCount > maxDicePerTerritory) return false;

  from.diceCount -= diceCount;
  to.diceCount += diceCount;
  from.powerUp = null;

  return true;
}

/// Reinforce: add 2 dice to [territoryId] (up to [maxDicePerTerritory]).
/// The territory must have the [PowerUpType.reinforce] power-up. Consumes the power-up.
/// Returns `true` if the action was successful.
bool useReinforce(int territoryId, GameState state) {
  if (territoryId < 0 || territoryId >= state.territories.length) return false;

  final Territory territory = state.territories[territoryId];
  if (territory.powerUp != PowerUpType.reinforce) return false;

  final int addAmount = math.min(2, maxDicePerTerritory - territory.diceCount);
  if (addAmount <= 0) return false;

  territory.diceCount += addAmount;
  territory.powerUp = null;

  return true;
}
