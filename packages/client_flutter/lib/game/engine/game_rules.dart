import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';

/// Information about a newly spawned power-up at round transition.
class PowerUpSpawnInfo {
  const PowerUpSpawnInfo({
    required this.territoryId,
    required this.powerUpType,
    required this.ownerId,
  });

  final int territoryId;
  final PowerUpType powerUpType;
  final int ownerId;
}

/// Result of ending a player's turn.
class EndTurnResult {
  const EndTurnResult({this.spawn});

  final PowerUpSpawnInfo? spawn;
}

/// Validates whether [fromTerritoryId] can attack [toTerritoryId] in [state].
bool canAttack(
  GameState state,
  int fromTerritoryId,
  int toTerritoryId, {
  bool checkAlliances = true,
}) {
  if (fromTerritoryId < 0 ||
      fromTerritoryId >= state.territories.length ||
      toTerritoryId < 0 ||
      toTerritoryId >= state.territories.length) {
    return false;
  }

  final Territory attacker = state.territories[fromTerritoryId];
  final Territory defender = state.territories[toTerritoryId];

  if (attacker.ownerIndex != state.currentPlayerIndex) return false;
  if (attacker.diceCount <= 1) return false;
  if (defender.ownerIndex == attacker.ownerIndex) return false;
  if (!attacker.hasNeighbor(toTerritoryId)) return false;

  if (checkAlliances &&
      state.allianceState != null &&
      defender.ownerIndex >= 0 &&
      state.allianceState!.areAllied(
        attacker.ownerIndex,
        defender.ownerIndex,
      )) {
    return false;
  }

  return true;
}

/// Alias matching TypeScript `isValidAttack(attackerId, defenderId, state)`.
bool isValidAttack(
  int attackerId,
  int defenderId,
  GameState state, {
  bool checkAlliances = false,
}) =>
    canAttack(
      state,
      attackerId,
      defenderId,
      checkAlliances: checkAlliances,
    );

/// Checks if [territoryId] owned by the active player can initiate an attack.
bool canAttackFrom(int territoryId, GameState state) {
  if (territoryId < 0 || territoryId >= state.territories.length) return false;
  final Territory territory = state.territories[territoryId];
  if (territory.diceCount <= 1) return false;
  if (territory.ownerIndex != state.currentPlayerIndex) return false;

  return territory.neighbors.any(
    (int nId) => state.territories[nId].ownerIndex != territory.ownerIndex,
  );
}

/// Executes an attack between [fromTerritoryId] and [toTerritoryId] and mutates [state].
///
/// Either a pre-computed [result] or a [random] generator must be provided.
BattleResult executeAttack(
  GameState state,
  int fromTerritoryId,
  int toTerritoryId, {
  BattleResult? result,
  SeededRandom? random,
}) {
  final Territory attacker = state.territories[fromTerritoryId];
  final Territory defender = state.territories[toTerritoryId];

  final BattleResult resolved = result ??
      resolveBattle(
        attacker.diceCount,
        defender.diceCount,
        random ?? SeededRandom(state.seed),
        attackerTerritory: attacker,
        defenderTerritory: defender,
        attackerTerritoryId: fromTerritoryId,
        defenderTerritoryId: toTerritoryId,
      );

  if (resolved.attackerWins) {
    final int movedDice = math.max(1, attacker.diceCount - 1);
    defender.ownerIndex = attacker.ownerIndex;
    defender.diceCount = movedDice;
    attacker.diceCount = 1;
  } else {
    attacker.diceCount = 1;
  }

  state.lastBattle = resolved;

  checkElimination(state);
  checkGameEnd(state);

  return resolved;
}

/// Marks players who own 0 territories as eliminated (`isAlive = false`).
void checkElimination(GameState state) {
  for (final Player player in state.players) {
    if (!player.isAlive) continue;
    final bool hasTerritory = state.territories.any(
      (Territory t) => t.ownerIndex == player.id,
    );
    if (!hasTerritory) {
      player.isAlive = false;
      final AllianceState? alliances = state.allianceState;
      if (alliances != null) {
        alliances.alliances.removeWhere(
          (AlliancePact a) => a.involves(player.id),
        );
        alliances.proposals.removeWhere(
          (AllianceProposal p) =>
              p.fromPlayer == player.id || p.toPlayer == player.id,
        );
      }
    }
  }
}

/// Checks if only 1 living player remains. Returns winner index or `null`.
int? checkGameEnd(GameState state) {
  final List<Player> alivePlayers = <Player>[
    for (final Player p in state.players)
      if (p.isAlive) p,
  ];
  if (alivePlayers.length == 1) {
    state.winner = alivePlayers.first.id;
    state.phase = GamePhase.gameOver;
    return state.winner;
  }
  return state.winner;
}

/// Alias matching TypeScript `checkWinner(state)`.
void checkWinner(GameState state) {
  checkGameEnd(state);
}

/// Distributes [count] reinforcement dice (plus reserve) across [playerId]'s territories.
///
/// Mirrors `distributeDice` in `packages/shared/src/game/GameRules.ts`.
void distributeDice(
  GameState state,
  int playerId,
  int count,
  SeededRandom rng,
) {
  final Player player = state.players[playerId];
  int remaining = count + player.reserveDice;
  player.reserveDice = 0;

  final List<Territory> playerTerritories = <Territory>[
    for (final Territory t in state.territories)
      if (t.ownerIndex == playerId) t,
  ];

  if (playerTerritories.isEmpty) return;

  bool distributed = true;
  while (remaining > 0 && distributed) {
    distributed = false;
    final List<Territory> shuffled = List<Territory>.of(playerTerritories);
    rng.shuffle(shuffled);

    for (final Territory t in shuffled) {
      if (remaining <= 0) break;
      if (t.diceCount < maxDicePerTerritory) {
        t.diceCount++;
        remaining--;
        distributed = true;
      }
    }
  }

  player.reserveDice = math.min(remaining, maxReserveDice);
}

/// Spawns a random power-up on an unoccupied territory when enabled.
///
/// Mirrors `spawnPowerUp` in `packages/shared/src/game/PowerUps.ts`.
PowerUpSpawnInfo? spawnPowerUp(GameState state, SeededRandom rng) {
  if (!state.powerUpsEnabled) return null;

  int currentCount = 0;
  final List<Territory> candidates = <Territory>[];
  for (final Territory t in state.territories) {
    if (t.powerUp != null) {
      currentCount++;
    } else {
      candidates.add(t);
    }
  }

  if (currentCount >= maxPowerUpsOnMap || candidates.isEmpty) {
    return null;
  }

  final Territory chosen = rng.pick(candidates);
  final PowerUpType type = rng.pick(PowerUpType.values);
  chosen.powerUp = type;
  return PowerUpSpawnInfo(
    territoryId: chosen.id,
    powerUpType: type,
    ownerId: chosen.ownerIndex,
  );
}

/// Advances to the next living player and increments `turnNumber` on round wrap.
EndTurnResult advancePlayer(GameState state, [SeededRandom? rng]) {
  final int playerCount = state.players.length;
  int next = (state.currentPlayerIndex + 1) % playerCount;

  int safety = 0;
  while (!state.players[next].isAlive && safety < playerCount) {
    next = (next + 1) % playerCount;
    safety++;
  }

  PowerUpSpawnInfo? spawn;
  final bool isNewRound = next <= state.currentPlayerIndex;
  if (isNewRound) {
    state.turnNumber++;
    if (rng != null) {
      spawn = spawnPowerUp(state, rng);
    }
  }

  state.currentPlayerIndex = next;
  state.phase = GamePhase.selectingAttacker;
  state.selectedTerritoryId = null;
  state.lastBattle = null;
  return EndTurnResult(spawn: spawn);
}

/// Ends the active player's turn: awards LCC reinforcements and advances turn.
///
/// Mirrors `endTurn` in `packages/shared/src/game/GameRules.ts`.
EndTurnResult endTurn(GameState state, SeededRandom random) {
  final Player player = state.players[state.currentPlayerIndex];
  final List<int> playerTerritoryIds = <int>[
    for (final Territory t in state.territories)
      if (t.ownerIndex == player.id) t.id,
  ];

  final int bonus = largestContiguousGroup(
    playerTerritoryIds,
    state.adjacency,
  );

  distributeDice(state, player.id, bonus, random);
  return advancePlayer(state, random);
}

/// Returns all territories the active player can currently attack from.
List<Territory> getAttackableTerritories(GameState state) {
  return <Territory>[
    for (final Territory t in state.territories)
      if (canAttackFrom(t.id, state)) t,
  ];
}

/// Returns all enemy neighbor territories that [attackerId] can target.
List<Territory> getValidTargets(int attackerId, GameState state) {
  final Territory attacker = state.territories[attackerId];
  return <Territory>[
    for (final int nId in attacker.neighbors)
      if (state.territories[nId].ownerIndex != attacker.ownerIndex)
        state.territories[nId],
  ];
}

bool _hasPositiveAdvantageAttack(GameState state, int playerId) {
  final AIPersonalityType personality =
      state.players[playerId].personality ?? AIPersonalityType.balanced;
  for (final Territory territory in state.territories) {
    if (territory.ownerIndex != playerId) continue;
    if (territory.diceCount <= 1) continue;

    final int effectiveDice = territory.diceCount +
        (state.powerUpsEnabled && territory.powerUp == PowerUpType.charge
            ? chargeExtraDice
            : 0);

    for (final int nId in territory.neighbors) {
      final Territory neighbor = state.territories[nId];
      if (neighbor.ownerIndex == playerId) continue;

      if (state.allianceState != null &&
          wouldBreakAlliance(
            state.allianceState!,
            playerId,
            neighbor.ownerIndex,
          ) &&
          !aiWouldBreakAlliance(
            state.allianceState!,
            state,
            playerId,
            personality,
          )) {
        continue;
      }

      if (effectiveDice - neighbor.diceCount >= 1) return true;
    }
  }
  return false;
}

/// Determines if an AI player should surrender due to consecutive desperate turns.
///
/// Mirrors `shouldAISurrender` in `packages/shared/src/game/GameRules.ts`.
bool shouldAISurrender(GameState state, int playerId) {
  final Player player = state.players[playerId];
  if (!player.isAlive) return false;

  final AIPersonalityType personality =
      player.personality ?? AIPersonalityType.balanced;
  if (personality == AIPersonalityType.reckless) return false;

  final int territoryCount = state.territories
      .where((Territory t) => t.ownerIndex == playerId)
      .length;
  final int territoryThreshold =
      personality == AIPersonalityType.aggressive ? 1 : 2;

  final bool isDesperate = territoryCount <= territoryThreshold &&
      !_hasPositiveAdvantageAttack(state, playerId);

  final int prev = state.consecutiveDesperate[playerId] ?? 0;

  if (isDesperate) {
    final int newCount = prev + 1;
    state.consecutiveDesperate[playerId] = newCount;
    return newCount >= 2;
  } else {
    state.consecutiveDesperate[playerId] = 0;
    return false;
  }
}

/// Distributes a surrendered player's territories to neighboring living players.
///
/// Mirrors `distributeSurrenderedTerritories` in `packages/shared/src/game/GameRules.ts`.
void distributeSurrenderedTerritories(GameState state, int playerId) {
  final List<Territory> surrendered = <Territory>[
    for (final Territory t in state.territories)
      if (t.ownerIndex == playerId) t,
  ];

  for (final Territory territory in surrendered) {
    final Map<int, int> neighborCounts = <int, int>{};
    for (final int nId in territory.neighbors) {
      final int neighborOwner = state.territories[nId].ownerIndex;
      if (neighborOwner == playerId || neighborOwner < 0) continue;
      if (!state.players[neighborOwner].isAlive) continue;
      neighborCounts[neighborOwner] = (neighborCounts[neighborOwner] ?? 0) + 1;
    }

    int newOwner = -1;
    if (neighborCounts.isNotEmpty) {
      int bestCount = 0;
      for (final MapEntry<int, int> entry in neighborCounts.entries) {
        final int ownerId = entry.key;
        final int count = entry.value;
        if (count > bestCount ||
            (count == bestCount && (newOwner == -1 || ownerId < newOwner))) {
          bestCount = count;
          newOwner = ownerId;
        }
      }
    } else {
      int bestCount = 0;
      for (final Player p in state.players) {
        if (!p.isAlive || p.id == playerId) continue;
        final int count = state.territories
            .where((Territory t) => t.ownerIndex == p.id)
            .length;
        if (count > bestCount ||
            (count == bestCount && (newOwner == -1 || p.id < newOwner))) {
          bestCount = count;
          newOwner = p.id;
        }
      }
    }

    if (newOwner != -1) {
      territory.ownerIndex = newOwner;
    }
  }

  state.players[playerId].isAlive = false;
  final AllianceState? alliances = state.allianceState;
  if (alliances != null) {
    alliances.alliances.removeWhere((AlliancePact a) => a.involves(playerId));
    alliances.proposals.removeWhere(
      (AllianceProposal p) =>
          p.fromPlayer == playerId || p.toPlayer == playerId,
    );
  }

  checkGameEnd(state);
}
