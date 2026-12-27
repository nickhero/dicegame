import 'dart:async';

import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:flutter/foundation.dart';

export 'package:client_flutter/controllers/controller_events.dart';

typedef IGameController = GameController;

/// Abstract contract decoupling all Flutter UI widgets from match execution.
///
/// Widgets interact with `LocalGameController` and `OnlineGameController`
/// identically through this interface.
abstract class GameController {
  /// Whether this controller is backed by an online multiplayer session.
  bool get isOnline;

  /// Reactive listenable emitting immutable snapshots of the current [GameState].
  ValueListenable<GameState> get stateListenable;

  /// Current [GameState] snapshot.
  GameState get state => stateListenable.value;

  /// Alias matching TypeScript `getState()`.
  GameState getState() => state;

  /// Player index controlled by the local user (`null` in pure spectator mode).
  int? get localPlayerIndex;

  /// Alias matching TypeScript `getLocalPlayerIndex()`.
  int? getLocalPlayerIndex() => localPlayerIndex;

  /// Whether it is currently the local human player's active turn.
  bool get isHumanTurn;

  /// Current game animation speed.
  GameSpeed get gameSpeed;

  /// Stream of resolved [BattleResult] instances for battle modal/animations.
  Stream<BattleResult> get battleStream;

  /// Stream of rich [BattleEvent] payloads.
  Stream<BattleEvent> get battleEventStream;

  /// Stream of [TurnChangedEvent] payloads.
  Stream<TurnChangedEvent> get turnChangedStream;

  /// Stream of [GameOverEvent] payloads.
  Stream<GameOverEvent> get gameOverStream;

  /// Stream of toast notification messages.
  Stream<String> get toastStream;

  /// Stream of typed [ToastEvent] notifications.
  Stream<ToastEvent> get toastEventStream;

  /// Stream of remaining seconds in the current turn timer.
  Stream<int> get turnTimerStream;

  /// Stream of incoming diplomatic [AllianceProposal]s targeting the local player.
  Stream<AllianceProposal> get allianceProposalStream;

  /// Selects a territory or triggers an attack if a valid attacker is already selected
  /// and [territoryId] is a valid adjacent enemy target.
  void selectTerritory(int territoryId);

  /// Executes an attack from [fromId] to [toId].
  Future<bool> executeAttack(int fromId, int toId);

  /// Alias matching TypeScript `attack(fromId, toId)`.
  Future<bool> attack(int fromId, int toId) => executeAttack(fromId, toId);

  /// Ends the active player's turn, awards LCC bonus dice, and advances the turn.
  Future<void> endTurn();

  /// Whether an undo snapshot is currently available for the active human turn.
  bool canUndo();

  /// Reverts the match state to the snapshot before the last human attack.
  Future<bool> undo();

  /// Surrenders the local player and distributes their territories.
  Future<void> surrender();

  /// Activates a manual power-up (`reinforce` or `fortify`).
  Future<bool> usePowerUp(
    PowerUpType type,
    int targetId, {
    int? sourceId,
    int diceCount = 1,
  });

  /// Proposes a diplomatic alliance with [targetPlayerIndex].
  Future<bool> proposeAlliance(int targetPlayerIndex);

  /// Responds to a pending alliance proposal identified by [proposalId].
  Future<void> respondAlliance(String proposalId, bool accept);

  /// Sets the AI and battle animation pacing speed.
  void setGameSpeed(GameSpeed speed);

  /// Alias matching TypeScript `setSpeed(speed)`.
  void setSpeed(GameSpeed speed) => setGameSpeed(speed);

  /// Starts match execution (triggers AI runner if first player is AI or spectator mode).
  void start();

  /// Pauses AI turn execution.
  void pause();

  /// Resumes AI turn execution.
  void resume();

  /// Releases streams, timers, and listeners.
  void dispose();

  /// Alias matching TypeScript `destroy()`.
  void destroy() => dispose();
}
