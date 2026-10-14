import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Deserializes server wire protocol messages ([WireGameState]) into Dart domain models (Ticket 07.3).
///
/// Mirrors `packages/client/src/network/deserializeState.ts`.
class WireDeserializer {
  const WireDeserializer._();

  static GameState deserializeWireState(Map<String, dynamic> wire) {
    // 1. Territories
    final List<dynamic> rawTerritories = (wire['territories'] as List<dynamic>?) ?? <dynamic>[];
    final List<Territory> territories = rawTerritories.map((dynamic item) {
      final Map<String, dynamic> wt = item as Map<String, dynamic>;
      final int id = wt['id'] as int;

      // Cells
      final List<dynamic> rawCells = (wt['cells'] as List<dynamic>?) ?? <dynamic>[];
      final List<Point> cells = rawCells.map((dynamic c) {
        if (c is List) {
          return Point((c[0] as num).toDouble(), (c[1] as num).toDouble());
        }
        if (c is Map) {
          return Point((c['x'] as num).toDouble(), (c['y'] as num).toDouble());
        }
        return const Point(0, 0);
      }).toList();

      // Center
      Point center = const Point(0, 0);
      final dynamic rawCenter = wt['center'];
      if (rawCenter is List && rawCenter.length >= 2) {
        center = Point((rawCenter[0] as num).toDouble(), (rawCenter[1] as num).toDouble());
      } else if (rawCenter is Map) {
        center = Point((rawCenter['x'] as num).toDouble(), (rawCenter['y'] as num).toDouble());
      }

      // Neighbors
      final List<dynamic> rawNeighbors = (wt['neighborIds'] as List<dynamic>?) ??
          (wt['neighbors'] as List<dynamic>?) ??
          <dynamic>[];
      final Set<int> neighbors = rawNeighbors.map((dynamic n) => (n as num).toInt()).toSet();

      // Owner & Dice
      final int owner = (wt['owner'] as num?)?.toInt() ?? (wt['ownerIndex'] as num?)?.toInt() ?? -1;
      final int dice = (wt['dice'] as num?)?.toInt() ?? (wt['diceCount'] as num?)?.toInt() ?? 1;

      // Power-up
      PowerUpType? powerUp;
      final dynamic rawPowerUp = wt['powerUp'];
      if (rawPowerUp is Map<String, dynamic>) {
        final dynamic type = rawPowerUp['type'];
        if (type is String) {
          powerUp = _parsePowerUpType(type);
        }
      } else if (rawPowerUp is String) {
        powerUp = _parsePowerUpType(rawPowerUp);
      }

      return Territory(
        id: id,
        cells: cells,
        center: center,
        neighbors: neighbors,
        ownerIndex: owner,
        diceCount: dice,
        powerUp: powerUp,
      );
    }).toList();

    // 2. Players
    final List<dynamic> rawPlayers = (wire['players'] as List<dynamic>?) ?? <dynamic>[];
    final List<Player> players = rawPlayers.map((dynamic item) {
      final Map<String, dynamic> wp = item as Map<String, dynamic>;
      final int id = (wp['index'] as num?)?.toInt() ?? (wp['id'] as num?)?.toInt() ?? 0;
      final String name = (wp['name'] as String?) ?? 'Player $id';
      final int color = (wp['color'] as num?)?.toInt() ?? 0x2196F3;
      final bool isAI = (wp['isAI'] as bool?) ?? false;
      final bool isAlive = (wp['alive'] as bool?) ?? (wp['isAlive'] as bool?) ?? true;
      final int reserveDice = (wp['reserveDice'] as num?)?.toInt() ?? 0;

      AIPersonalityType? personality;
      if (isAI && wp['personality'] is String) {
        personality = _parseAIPersonality(wp['personality'] as String);
      }

      return Player(
        id: id,
        name: name,
        color: color,
        isAI: isAI,
        isAlive: isAlive,
        reserveDice: reserveDice,
        personality: personality,
      );
    }).toList();

    // 3. Adjacency
    final Map<int, Set<int>> adjacency = <int, Set<int>>{};
    for (final Territory t in territories) {
      adjacency[t.id] = Set<int>.of(t.neighbors);
    }

    // 4. Turn & Phase
    final int currentPlayerIndex = (wire['currentPlayerIndex'] as num?)?.toInt() ?? 0;
    final int turnNumber = (wire['turnNumber'] as num?)?.toInt() ?? 1;
    final bool gameOver = (wire['gameOver'] as bool?) ?? false;

    GamePhase phase;
    if (gameOver) {
      phase = GamePhase.gameOver;
    } else {
      final String? phaseStr = wire['phase'] as String?;
      if (phaseStr == 'selectingDefender') {
        phase = GamePhase.selectingDefender;
      } else if (phaseStr == 'gameOver') {
        phase = GamePhase.gameOver;
      } else {
        phase = GamePhase.selectingAttacker;
      }
    }

    final int? winner = (wire['winner'] as num?)?.toInt();

    // 5. Alliances
    AllianceState? allianceState;
    final bool alliancesEnabled = (wire['alliancesEnabled'] as bool?) ?? false;
    final List<dynamic>? rawAlliances = wire['alliances'] as List<dynamic>?;

    if (alliancesEnabled || (rawAlliances != null && rawAlliances.isNotEmpty)) {
      final List<AlliancePact> alliances = <AlliancePact>[];
      if (rawAlliances != null) {
        for (final dynamic a in rawAlliances) {
          if (a is Map<String, dynamic>) {
            final int p1 = (a['player1Index'] as num?)?.toInt() ?? (a['player1'] as num?)?.toInt() ?? 0;
            final int p2 = (a['player2Index'] as num?)?.toInt() ?? (a['player2'] as num?)?.toInt() ?? 0;
            final int createdTurn = (a['formedOnTurn'] as num?)?.toInt() ?? (a['createdTurn'] as num?)?.toInt() ?? 1;
            alliances.add(AlliancePact(playerA: p1, playerB: p2, createdTurn: createdTurn));
          }
        }
      }

      final Map<int, int> reputation = <int, int>{
        for (final Player p in players) p.id: 50,
      };

      allianceState = AllianceState(
        alliances: alliances,
        reputation: reputation,
      );
    }

    // 6. Power-ups
    final List<dynamic>? rawPowerUps = wire['powerUpLocations'] as List<dynamic>?;
    if (rawPowerUps != null) {
      for (final dynamic wp in rawPowerUps) {
        if (wp is Map<String, dynamic>) {
          final int? tid = (wp['territoryId'] as num?)?.toInt();
          final String? typeStr = wp['type'] as String?;
          if (tid != null && typeStr != null) {
            final Territory? t = territories.where((Territory item) => item.id == tid).firstOrNull;
            if (t != null) {
              t.powerUp = _parsePowerUpType(typeStr);
            }
          }
        }
      }
    }

    final bool powerUpsEnabled = (rawPowerUps != null && rawPowerUps.isNotEmpty) ||
        territories.any((Territory t) => t.powerUp != null);

    return GameState(
      territories: territories,
      players: players,
      adjacency: adjacency,
      currentPlayerIndex: currentPlayerIndex,
      turnNumber: turnNumber,
      phase: phase,
      winner: winner,
      allianceState: allianceState,
      powerUpsEnabled: powerUpsEnabled,
      config: GameConfig(
        playerCount: players.length,
        territoryCount: territories.length,
        powerUps: powerUpsEnabled,
        alliances: alliancesEnabled,
      ),
    );
  }

  static PowerUpType? _parsePowerUpType(String type) {
    switch (type.toLowerCase()) {
      case 'shield':
        return PowerUpType.shield;
      case 'charge':
        return PowerUpType.charge;
      case 'fortify':
        return PowerUpType.fortify;
      case 'reinforce':
        return PowerUpType.reinforce;
      default:
        return null;
    }
  }

  static AIPersonalityType? _parseAIPersonality(String personality) {
    switch (personality.toLowerCase()) {
      case 'cautious':
        return AIPersonalityType.cautious;
      case 'balanced':
        return AIPersonalityType.balanced;
      case 'aggressive':
        return AIPersonalityType.aggressive;
      case 'reckless':
        return AIPersonalityType.reckless;
      case 'expansionist':
        return AIPersonalityType.expansionist;
      case 'turtle':
        return AIPersonalityType.turtle;
      default:
        return null;
    }
  }
}
