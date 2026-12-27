import 'dart:async';

import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';

export 'package:client_flutter/game/models/enums.dart' show GameSpeed;

typedef SpeedMode = GameSpeed;

/// Summary of reinforcement dice distributed to a player at turn end.
class DiceDistributionData {
  const DiceDistributionData({
    required this.playerId,
    required this.deltas,
    required this.totalBonus,
  });

  final int playerId;

  /// Map of `territoryId -> bonus dice added`.
  final Map<int, int> deltas;
  final int totalBonus;
}

/// Payload emitted when a battle is resolved.
class BattleEvent {
  const BattleEvent({
    required this.result,
    required this.attackerId,
    required this.defenderId,
    required this.attackerPlayerIndex,
    required this.defenderPlayerIndex,
    required this.attackerDiceCountBefore,
    required this.defenderDiceCountBefore,
    required this.turnNumber,
    this.attackerHadCharge = false,
    this.defenderHadShield = false,
  });

  final BattleResult result;
  final int attackerId;
  final int defenderId;
  final int attackerPlayerIndex;
  final int defenderPlayerIndex;
  final int attackerDiceCountBefore;
  final int defenderDiceCountBefore;
  final int turnNumber;
  final bool attackerHadCharge;
  final bool defenderHadShield;

  List<int> get attackerDice => result.attackerRolls;
  List<int> get defenderDice => result.defenderRolls;
  int get attackerTotal => result.attackerTotal;
  int get defenderTotal => result.defenderTotal;
  bool get attackerWon => result.attackerWins;
  bool get conquered => result.attackerWins;
}

/// Payload emitted when the active turn transitions to the next player.
class TurnChangedEvent {
  const TurnChangedEvent({
    required this.previousPlayerIndex,
    required this.currentPlayerIndex,
    required this.turnNumber,
    required this.bonusDice,
    this.distribution,
    this.powerUpSpawns = const <PowerUpSpawnInfo>[],
  });

  final int previousPlayerIndex;
  final int currentPlayerIndex;
  final int turnNumber;
  final int bonusDice;
  final DiceDistributionData? distribution;
  final List<PowerUpSpawnInfo> powerUpSpawns;
}

/// Payload emitted when a match concludes.
class GameOverEvent {
  const GameOverEvent({
    required this.winner,
    required this.turnNumber,
    this.stats,
  });

  final int? winner;
  final int turnNumber;
  final Map<String, Object?>? stats;
}

/// Severity category for UI toast notifications.
enum ToastType {
  info,
  warning,
  error,
}

/// Payload for UI toast notifications.
class ToastEvent {
  const ToastEvent({
    required this.message,
    this.type = ToastType.info,
  });

  final String message;
  final ToastType type;
}

/// Payload emitted when an AI player performs an action.
class AIActionEvent {
  const AIActionEvent({
    required this.playerIndex,
    required this.actionType,
    this.details = const <String, Object?>{},
  });

  final int playerIndex;
  final String actionType;
  final Map<String, Object?> details;
}

/// Optional callback hooks mirroring TypeScript `GameControllerEvents`.
class GameControllerCallbacks {
  const GameControllerCallbacks({
    this.onStateUpdate,
    this.onBattleResult,
    this.onTurnChanged,
    this.onGameOver,
    this.onEventLog,
    this.onToast,
    this.onAllianceProposal,
    this.onAIAction,
  });

  final void Function(GameState state, {bool animated})? onStateUpdate;
  final FutureOr<void> Function(BattleEvent data)? onBattleResult;
  final void Function(TurnChangedEvent data)? onTurnChanged;
  final void Function(int? winner, {Map<String, Object?>? stats})? onGameOver;
  final void Function(String message, int color)? onEventLog;
  final void Function(String message, ToastType type)? onToast;
  final void Function(AllianceProposal proposal)? onAllianceProposal;
  final void Function(AIActionEvent action)? onAIAction;
}
