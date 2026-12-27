import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';

export 'package:client_flutter/game/models/alliance_models.dart'
    show AlliancePact, AllianceProposal, AllianceState;

typedef Alliance = AlliancePact;

/// Creates an initial [AllianceState] for [playerCount] players.
AllianceState createAllianceState(int playerCount) =>
    AllianceState.initial(playerCount);

String _pairKey(int a, int b) => '${math.min(a, b)}-${math.max(a, b)}';

/// Checks if two players are currently allied.
bool areAllied(AllianceState state, int p1, int p2) {
  return state.alliances.any(
    (AlliancePact a) =>
        (a.player1 == p1 && a.player2 == p2) ||
        (a.player1 == p2 && a.player2 == p1),
  );
}

/// Returns all allies of [playerId].
List<int> getAllies(AllianceState state, int playerId) {
  final List<int> allies = <int>[];
  for (final AlliancePact a in state.alliances) {
    if (a.player1 == playerId) allies.add(a.player2);
    if (a.player2 == playerId) allies.add(a.player1);
  }
  return allies;
}

/// Checks if an attack from [attackerPlayerId] to [defenderPlayerId] violates an alliance.
bool wouldBreakAlliance(
  AllianceState state,
  int attackerPlayerId,
  int defenderPlayerId,
) {
  return areAllied(state, attackerPlayerId, defenderPlayerId);
}

/// Forms an alliance between [p1] and [p2].
AlliancePact formAlliance(
  AllianceState state,
  int p1,
  int p2,
  int turnNumber, [
  int duration = defaultAllianceDuration,
]) {
  state.alliances.removeWhere(
    (AlliancePact a) =>
        (a.player1 == p1 && a.player2 == p2) ||
        (a.player1 == p2 && a.player2 == p1),
  );

  final AlliancePact alliance = AlliancePact(
    playerA: math.min(p1, p2),
    playerB: math.max(p1, p2),
    createdTurn: turnNumber,
    turnsRemaining: duration,
  );
  state.alliances.add(alliance);
  return alliance;
}

/// Breaks an alliance (betrayal) and applies reputation penalty to [breakerId].
void breakAlliance(
  AllianceState state,
  int breakerId,
  int otherId,
) {
  state.alliances.removeWhere(
    (AlliancePact a) =>
        (a.player1 == breakerId && a.player2 == otherId) ||
        (a.player1 == otherId && a.player2 == breakerId),
  );

  final int rep = state.reputation[breakerId] ?? 50;
  state.reputation[breakerId] = math.max(0, rep - betrayalReputationPenalty);

  final String key = _pairKey(breakerId, otherId);
  state.betrayals[key] = (state.betrayals[key] ?? 0) + 1;
}

/// Result of processing alliance durations and proposals at round transition.
class AllianceTickResult {
  const AllianceTickResult({
    required this.expired,
    required this.newProposals,
  });

  final List<AlliancePact> expired;
  final List<AllianceProposal> newProposals;
}

/// Processes alliance tick at end of round — expires old alliances and generates AI proposals.
AllianceTickResult tickAlliances(
  AllianceState allianceState,
  GameState gameState,
  SeededRandom rng,
) {
  final List<AlliancePact> expired = <AlliancePact>[];
  final List<AllianceProposal> newProposals = <AllianceProposal>[];

  // Defensive cleanup: remove alliances involving dead players
  allianceState.alliances.removeWhere((AlliancePact a) {
    final bool p1Alive = a.player1 >= 0 &&
        a.player1 < gameState.players.length &&
        gameState.players[a.player1].isAlive;
    final bool p2Alive = a.player2 >= 0 &&
        a.player2 < gameState.players.length &&
        gameState.players[a.player2].isAlive;
    return !(p1Alive && p2Alive);
  });

  // Auto-break alliances when only 2 players remain — prevents stalemate
  final List<Player> alivePlayers = <Player>[
    for (final Player p in gameState.players)
      if (p.isAlive) p,
  ];
  if (alivePlayers.length <= 2) {
    expired.addAll(allianceState.alliances);
    allianceState.alliances = <AlliancePact>[];
    allianceState.proposals = <AllianceProposal>[];
    return AllianceTickResult(expired: expired, newProposals: newProposals);
  }

  // Tick duration and expire
  final List<AlliancePact> remaining = <AlliancePact>[];
  for (final AlliancePact a in allianceState.alliances) {
    a.duration--;
    if (a.duration <= 0) {
      expired.add(a);
      for (final int pid in <int>[a.player1, a.player2]) {
        final int rep = allianceState.reputation[pid] ?? 50;
        allianceState.reputation[pid] =
            math.min(100, rep + allianceExpireReputationBonus);
      }
    } else {
      remaining.add(a);
    }
  }
  allianceState.alliances = remaining;

  // Retain unexpired proposals with createdTurn
  final List<AllianceProposal> retainedProposals = <AllianceProposal>[];
  for (final AllianceProposal p in allianceState.proposals) {
    final bool fromAlive = p.fromPlayer >= 0 &&
        p.fromPlayer < gameState.players.length &&
        gameState.players[p.fromPlayer].isAlive;
    final bool toAlive = p.toPlayer >= 0 &&
        p.toPlayer < gameState.players.length &&
        gameState.players[p.toPlayer].isAlive;
    if (!fromAlive || !toAlive) continue;
    if (p.createdTurn != null &&
        gameState.turnNumber <=
            p.createdTurn! + gameState.players.length * 2) {
      retainedProposals.add(p);
    }
  }
  allianceState.proposals = retainedProposals;

  // AI proposal generation
  for (final Player player in gameState.players) {
    if (player.isHuman || !player.isAlive || player.personality == null) {
      continue;
    }

    final AllianceProposal? proposal = generateAIProposal(
      allianceState,
      gameState,
      player.id,
      player.personality!,
      rng,
    );
    if (proposal != null) {
      allianceState.proposals.add(proposal);
      newProposals.add(proposal);
    }
  }

  return AllianceTickResult(expired: expired, newProposals: newProposals);
}

/// AI decides whether to propose an alliance.
AllianceProposal? generateAIProposal(
  AllianceState allianceState,
  GameState gameState,
  int playerId,
  AIPersonalityType personality,
  SeededRandom rng,
) {
  if (playerId < 0 || playerId >= gameState.players.length) return null;
  final Player player = gameState.players[playerId];
  if (!player.isAlive) return null;

  final int aliveCount =
      gameState.players.where((Player p) => p.isAlive).length;
  if (aliveCount <= 2) return null;

  final List<int> currentAllies = getAllies(allianceState, playerId);
  if (currentAllies.isNotEmpty) return null;

  final double willingness = _getAllianceWillingness(personality);
  if (rng.next() > willingness) return null;

  final int myTerritories = gameState.territories
      .where((Territory t) => t.ownerIndex == playerId)
      .length;
  int? bestTarget;
  double bestScore = double.negativeInfinity;

  for (final Player other in gameState.players) {
    if (other.id == playerId || !other.isAlive || other.isHuman) continue;
    if (areAllied(allianceState, playerId, other.id)) continue;

    final int otherRep = allianceState.reputation[other.id] ?? 50;
    if (otherRep < minReputationForProposal) continue;

    final int betrayalCount =
        allianceState.betrayals[_pairKey(playerId, other.id)] ?? 0;
    if (betrayalCount >= 2) continue;

    final int otherTerritories = gameState.territories
        .where((Territory t) => t.ownerIndex == other.id)
        .length;
    final int strengthDiff = (myTerritories - otherTerritories).abs();
    double score = (10 - strengthDiff).toDouble();

    if (personality == AIPersonalityType.cautious ||
        personality == AIPersonalityType.turtle) {
      score += 3;
    }
    if (personality == AIPersonalityType.reckless) {
      score -= 3;
    }

    score -= betrayalCount * 5;

    if (score > bestScore) {
      bestScore = score;
      bestTarget = other.id;
    }
  }

  // Also consider proposing to human players
  final List<Player> humanPlayers = <Player>[
    for (final Player p in gameState.players)
      if (p.isHuman && p.isAlive && p.id != playerId) p,
  ];
  if (humanPlayers.isNotEmpty && (bestTarget == null || rng.next() < 0.3)) {
    for (final Player human in humanPlayers) {
      if (!areAllied(allianceState, playerId, human.id)) {
        final int humanRep = allianceState.reputation[human.id] ?? 50;
        if (humanRep >= minReputationForProposal) {
          bestTarget = human.id;
          break;
        }
      }
    }
  }

  if (bestTarget == null || bestTarget == playerId) return null;

  return AllianceProposal(
    fromPlayer: playerId,
    toPlayer: bestTarget,
    duration: defaultAllianceDuration,
  );
}

/// AI decides whether to accept an [AllianceProposal].
bool aiWouldAcceptProposal(
  AllianceState allianceState,
  GameState gameState,
  AllianceProposal proposal,
) {
  if (proposal.toPlayer < 0 || proposal.toPlayer >= gameState.players.length) {
    return false;
  }
  final Player player = gameState.players[proposal.toPlayer];
  if (!player.isAlive || player.personality == null) return false;

  final int proposerRep = allianceState.reputation[proposal.fromPlayer] ?? 50;
  if (proposerRep < minReputationForProposal) return false;

  final List<int> currentAllies = getAllies(allianceState, proposal.toPlayer);
  if (currentAllies.isNotEmpty) return false;

  final double willingness = _getAllianceWillingness(player.personality!);
  return willingness > 0.3;
}

/// AI decides whether to break an existing alliance to attack.
bool aiWouldBreakAlliance(
  AllianceState allianceState,
  GameState gameState,
  int attackerId,
  AIPersonalityType personality,
) {
  if (personality == AIPersonalityType.reckless) return true;
  if (personality == AIPersonalityType.aggressive) {
    if (gameState.territories.isEmpty) return false;
    final int myTerritories = gameState.territories
        .where((Territory t) => t.ownerIndex == attackerId)
        .length;
    return (myTerritories / gameState.territories.length) > 0.4;
  }
  return false;
}

/// Removes all alliances and proposals involving a dead player.
/// Preserves reputation and betrayal history.
void cleanupDeadPlayerAlliances(AllianceState allianceState, int playerId) {
  allianceState.alliances.removeWhere(
    (AlliancePact a) => a.player1 == playerId || a.player2 == playerId,
  );
  allianceState.proposals.removeWhere(
    (AllianceProposal p) =>
        p.fromPlayer == playerId || p.toPlayer == playerId,
  );
}

double _getAllianceWillingness(AIPersonalityType personality) {
  switch (personality) {
    case AIPersonalityType.cautious:
      return 0.7;
    case AIPersonalityType.turtle:
      return 0.8;
    case AIPersonalityType.expansionist:
      return 0.5;
    case AIPersonalityType.balanced:
      return 0.4;
    case AIPersonalityType.aggressive:
      return 0.2;
    case AIPersonalityType.reckless:
      return 0.1;
  }
}
