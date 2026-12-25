import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/ai_personality.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/power_ups.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';

export 'package:client_flutter/game/engine/ai_personality.dart' show AIMove;

/// Represents a recorded power-up activation by the AI.
class PowerUpAction {
  const PowerUpAction({
    required this.type,
    required this.playerId,
    this.territoryId,
    this.fromId,
    this.toId,
    this.diceCount,
  });

  final String type;
  final int playerId;
  final int? territoryId;
  final int? fromId;
  final int? toId;
  final int? diceCount;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is PowerUpAction &&
        other.type == type &&
        other.playerId == playerId &&
        other.territoryId == territoryId &&
        other.fromId == fromId &&
        other.toId == toId &&
        other.diceCount == diceCount;
  }

  @override
  int get hashCode =>
      Object.hash(type, playerId, territoryId, fromId, toId, diceCount);
}

/// Result of an AI power-up evaluation step.
class PowerUpResult {
  const PowerUpResult({
    required this.description,
    required this.action,
  });

  final String description;
  final PowerUpAction? action;
}

/// Information about an alliance broken during an AI attack.
class AllianceBrokenInfo {
  const AllianceBrokenInfo({
    required this.breakerId,
    required this.otherId,
  });

  final int breakerId;
  final int otherId;
}

/// Record of an attack executed during an AI turn.
class AITurnAttack {
  const AITurnAttack({
    required this.attackerId,
    required this.defenderId,
    this.allianceBroken,
  });

  final int attackerId;
  final int defenderId;
  final AllianceBrokenInfo? allianceBroken;
}

/// Calculates effective dice advantage accounting for power-ups on attacker/defender.
int effectiveAdvantage(
  int attackerDice,
  int defenderDice, [
  PowerUpType? attackerPowerUp,
  PowerUpType? defenderPowerUp,
]) {
  int adv = attackerDice - defenderDice;
  if (attackerPowerUp == PowerUpType.charge) adv += chargeExtraDice;
  if (defenderPowerUp == PowerUpType.shield) adv -= shieldDefenseBonus;
  return adv;
}

/// Finds all possible attacks for the current AI player (or [playerIndexOverride]).
///
/// When [visibleSet] is provided, only attacks against visible territories are considered.
/// Advantage accounts for charge/shield power-ups.
/// Filters out attacks on allied players unless AI personality allows breaking.
List<AIMove> findPossibleMoves(
  GameState state, [
  Set<int>? visibleSet,
  int? playerIndexOverride,
]) {
  final int playerId = playerIndexOverride ?? state.currentPlayerIndex;
  final Player player = state.players[playerId];
  final List<AIMove> moves = <AIMove>[];

  for (final Territory territory in state.territories) {
    if (territory.ownerIndex != playerId) continue;
    if (territory.diceCount <= 1) continue;

    final bool hasEnemyNeighbor = territory.neighbors.any(
      (int nId) => state.territories[nId].ownerIndex != territory.ownerIndex,
    );
    if (!hasEnemyNeighbor) continue;

    for (final int neighborId in territory.neighbors) {
      final Territory neighbor = state.territories[neighborId];
      if (neighbor.ownerIndex == playerId) continue;
      if (visibleSet != null && !visibleSet.contains(neighborId)) continue;

      if (state.allianceState != null &&
          neighbor.ownerIndex >= 0 &&
          wouldBreakAlliance(
            state.allianceState!,
            playerId,
            neighbor.ownerIndex,
          )) {
        final AIPersonalityType personality =
            player.personality ?? AIPersonalityType.balanced;
        if (!aiWouldBreakAlliance(
          state.allianceState!,
          state,
          playerId,
          personality,
        )) {
          continue;
        }
      }

      final int adv = effectiveAdvantage(
        territory.diceCount,
        neighbor.diceCount,
        territory.powerUp,
        neighbor.powerUp,
      );
      final double winProb = estimateWinProbability(
        territory.diceCount,
        neighbor.diceCount,
        attackerPowerUp: territory.powerUp,
        defenderPowerUp: neighbor.powerUp,
      );

      moves.add(
        AIMove(
          attackerId: territory.id,
          defenderId: neighborId,
          advantage: adv,
          winProbability: winProb,
        ),
      );
    }
  }

  return moves;
}

/// Uses any available manual power-ups (Reinforce, Fortify) on the AI's territories.
List<PowerUpResult> useAIPowerUps(GameState state) {
  final int playerId = state.currentPlayerIndex;
  final List<PowerUpResult> results = <PowerUpResult>[];

  // Use all Reinforce power-ups first (free +2 dice)
  for (final Territory t in state.territories) {
    if (t.ownerIndex != playerId || t.powerUp != PowerUpType.reinforce) {
      continue;
    }
    if (t.diceCount >= maxDicePerTerritory) {
      t.powerUp = null;
      results.add(
        PowerUpResult(
          description:
              'discarded reinforce on T${t.id} (already at max dice)',
          action: null,
        ),
      );
      continue;
    }
    final int before = t.diceCount;
    if (useReinforce(t.id, state)) {
      results.add(
        PowerUpResult(
          description: 'reinforced T${t.id} ($before→${t.diceCount} dice)',
          action: PowerUpAction(
            type: 'reinforce',
            territoryId: t.id,
            playerId: playerId,
          ),
        ),
      );
    }
  }

  // Use Fortify: move dice to adjacent owned territories
  for (final Territory t in state.territories) {
    if (t.ownerIndex != playerId || t.powerUp != PowerUpType.fortify) {
      continue;
    }

    if (t.diceCount <= 1) {
      t.powerUp = null;
      results.add(
        PowerUpResult(
          description: 'discarded fortify on T${t.id} (only 1 die)',
          action: null,
        ),
      );
      continue;
    }

    ({int id, int dice, int priority})? bestTarget;
    for (final int nId in t.neighbors) {
      final Territory n = state.territories[nId];
      if (n.ownerIndex != playerId) continue;
      if (n.diceCount >= maxDicePerTerritory) continue;

      final bool isFrontier = n.neighbors.any(
        (int nnId) => state.territories[nnId].ownerIndex != playerId,
      );
      final int priority = isFrontier ? 2 : 1;

      if (bestTarget == null ||
          priority > bestTarget.priority ||
          (priority == bestTarget.priority && n.diceCount < bestTarget.dice)) {
        bestTarget = (id: n.id, dice: n.diceCount, priority: priority);
      }
    }

    if (bestTarget != null) {
      final int movable = math.min(
        3,
        math.min(t.diceCount - 1, maxDicePerTerritory - bestTarget.dice),
      );
      if (movable > 0 && useFortify(t.id, bestTarget.id, movable, state)) {
        results.add(
          PowerUpResult(
            description:
                'fortified T${bestTarget.id} with $movable dice from T${t.id}',
            action: PowerUpAction(
              type: 'fortify',
              fromId: t.id,
              toId: bestTarget.id,
              diceCount: movable,
              playerId: playerId,
            ),
          ),
        );
        continue;
      }
    }

    t.powerUp = null;
    results.add(
      PowerUpResult(
        description: 'discarded fortify on T${t.id} (no valid target)',
        action: null,
      ),
    );
  }

  return results;
}

AIPersonality _getPersonality(GameState state, [int? playerIndex]) {
  final Player player =
      state.players[playerIndex ?? state.currentPlayerIndex];
  final Object? custom = player.customPersonalityConfig;
  if (custom is AIPersonality) {
    return custom;
  }
  final AIPersonalityType type =
      player.personality ?? AIPersonalityType.balanced;
  return personalities[type] ?? personalities[AIPersonalityType.balanced]!;
}

/// Selects the best single move for the AI based on its personality.
///
/// Mirrors `selectBestMove` in `packages/shared/src/game/AIPlayer.ts`.
AIMove? selectBestMove(
  GameState state,
  SeededRandom rng, {
  AIPersonality? personalityOverride,
  Set<int>? visibleSet,
}) {
  final AIPersonality personality =
      personalityOverride ?? _getPersonality(state);
  final List<AIMove> moves = findPossibleMoves(state, visibleSet);

  final List<AIMove> validMoves = filterMovesByPersonality(moves, personality);
  if (validMoves.isEmpty) return null;

  final List<({AIMove move, num score})> scored = <({AIMove move, num score})>[
    for (final AIMove m in validMoves)
      (move: m, score: scoreMove(m, personality, state)),
  ];

  scored.sort(
    (({AIMove move, num score}) a, ({AIMove move, num score}) b) =>
        b.score.compareTo(a.score),
  );

  final num bestScore = scored.first.score;
  final List<({AIMove move, num score})> topMoves =
      <({AIMove move, num score})>[
    for (final ({AIMove move, num score}) s in scored)
      if (s.score >= bestScore - 1) s,
  ];

  return rng.pick(topMoves).move;
}

/// Executes one AI turn: makes attacks until no favorable moves remain
/// or the personality's attack limit is reached.
///
/// Mirrors `executeAITurn` in `packages/shared/src/game/AIPlayer.ts`.
List<AITurnAttack> executeAITurn(
  GameState state,
  SeededRandom rng, {
  AIPersonality? personalityOverride,
  Set<int>? visibleSet,
}) {
  final AIPersonality personality =
      personalityOverride ?? _getPersonality(state);
  final List<AITurnAttack> attacks = <AITurnAttack>[];
  int safety = 0;

  while (safety < 50 && attacks.length < personality.maxAttacksPerTurn) {
    safety++;
    final AIMove? move = selectBestMove(
      state,
      rng,
      personalityOverride: personality,
      visibleSet: visibleSet,
    );
    if (move == null) break;

    if (!isValidAttack(move.attackerId, move.defenderId, state)) break;

    final int defenderOwner = state.territories[move.defenderId].ownerIndex;
    AllianceBrokenInfo? allianceBroken;

    if (state.allianceState != null &&
        defenderOwner >= 0 &&
        wouldBreakAlliance(
          state.allianceState!,
          state.currentPlayerIndex,
          defenderOwner,
        )) {
      breakAlliance(
        state.allianceState!,
        state.currentPlayerIndex,
        defenderOwner,
      );
      allianceBroken = AllianceBrokenInfo(
        breakerId: state.currentPlayerIndex,
        otherId: defenderOwner,
      );
    }

    attacks.add(
      AITurnAttack(
        attackerId: move.attackerId,
        defenderId: move.defenderId,
        allianceBroken: allianceBroken,
      ),
    );

    executeAttack(
      state,
      move.attackerId,
      move.defenderId,
      random: rng,
    );

    if (state.phase == GamePhase.gameOver) break;
  }

  return attacks;
}

/// Static decision planner helper class matching Ticket 02.2 (`AIPlayer.chooseMoves`).
class AIPlayer {
  const AIPlayer._();

  /// Computes the prioritized list of valid candidate moves for [playerIndex]
  /// according to their personality profile and attack cap.
  static List<AIMove> chooseMoves(
    GameState state,
    int playerIndex, {
    AIPersonality? personalityOverride,
    Set<int>? visibleSet,
  }) {
    final AIPersonality personality =
        personalityOverride ?? _getPersonality(state, playerIndex);
    final List<AIMove> candidates =
        findPossibleMoves(state, visibleSet, playerIndex);
    final List<AIMove> filtered =
        filterMovesByPersonality(candidates, personality);
    if (filtered.isEmpty) return const <AIMove>[];

    final List<AIMove> scored = <AIMove>[
      for (final AIMove m in filtered)
        m.copyWith(score: scoreMove(m, personality, state).toDouble()),
    ];

    scored.sort((AIMove a, AIMove b) => b.score.compareTo(a.score));

    if (personality.maxAttacksPerTurn.isFinite) {
      final int cap = personality.maxAttacksPerTurn.toInt();
      if (scored.length > cap) {
        return scored.sublist(0, cap);
      }
    }
    return scored;
  }
}
