import 'dart:async';

import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:flutter/foundation.dart';

/// Implementation of [GameController] connecting online matches to the backend (Ticket 07.4).
class OnlineGameController extends GameController {
  OnlineGameController({
    required this.socketService,
    required GameState initialState,
    int? localPlayerIndex,
    GameSpeed gameSpeed = GameSpeed.normal,
  })  : _localPlayerIndex = localPlayerIndex,
        _gameSpeed = gameSpeed,
        _stateNotifier = ValueNotifier<GameState>(initialState) {
    _subscribeSocket();
  }

  final GameSocketService socketService;
  final ValueNotifier<GameState> _stateNotifier;
  int? _localPlayerIndex;
  GameSpeed _gameSpeed;

  final StreamController<BattleResult> _battleController = StreamController<BattleResult>.broadcast(sync: true);
  final StreamController<BattleEvent> _battleEventController = StreamController<BattleEvent>.broadcast(sync: true);
  final StreamController<TurnChangedEvent> _turnChangedController = StreamController<TurnChangedEvent>.broadcast(sync: true);
  final StreamController<GameOverEvent> _gameOverController = StreamController<GameOverEvent>.broadcast(sync: true);
  final StreamController<String> _toastController = StreamController<String>.broadcast(sync: true);
  final StreamController<ToastEvent> _toastEventController = StreamController<ToastEvent>.broadcast(sync: true);
  final StreamController<int> _turnTimerController = StreamController<int>.broadcast(sync: true);
  final StreamController<AllianceProposal> _allianceProposalController = StreamController<AllianceProposal>.broadcast(sync: true);

  final List<StreamSubscription<dynamic>> _subscriptions = <StreamSubscription<dynamic>>[];

  @override
  bool get isOnline => true;

  @override
  ValueListenable<GameState> get stateListenable => _stateNotifier;

  @override
  GameState get state => _stateNotifier.value;

  @override
  int? get localPlayerIndex => _localPlayerIndex;

  set localPlayerIndex(int? value) => _localPlayerIndex = value;

  @override
  bool get isHumanTurn {
    if (_localPlayerIndex == null) return false;
    return state.currentPlayerIndex == _localPlayerIndex &&
        state.phase != GamePhase.gameOver;
  }

  @override
  GameSpeed get gameSpeed => _gameSpeed;

  @override
  Stream<BattleResult> get battleStream => _battleController.stream;

  @override
  Stream<BattleEvent> get battleEventStream => _battleEventController.stream;

  @override
  Stream<TurnChangedEvent> get turnChangedStream => _turnChangedController.stream;

  @override
  Stream<GameOverEvent> get gameOverStream => _gameOverController.stream;

  @override
  Stream<String> get toastStream => _toastController.stream;

  @override
  Stream<ToastEvent> get toastEventStream => _toastEventController.stream;

  @override
  Stream<int> get turnTimerStream => _turnTimerController.stream;

  @override
  Stream<AllianceProposal> get allianceProposalStream => _allianceProposalController.stream;

  void _subscribeSocket() {
    _subscriptions.add(
      socketService.stateStream.listen((GameState newState) {
        _stateNotifier.value = newState;
        if (newState.phase == GamePhase.gameOver) {
          _gameOverController.add(
            GameOverEvent(
              winner: newState.winner,
              turnNumber: newState.turnNumber,
            ),
          );
        }
      }),
    );

    _subscriptions.add(
      socketService.battleResultStream.listen((BattleResultPayload b) {
        final int aTotal = b.attackerTotal ?? b.attackerDice.fold(0, (int acc, int x) => acc + x);
        final int dTotal = b.defenderTotal ?? b.defenderDice.fold(0, (int acc, int x) => acc + x);

        final BattleResult result = BattleResult(
          attackerTerritoryId: b.attackerTerritoryId,
          defenderTerritoryId: b.defenderTerritoryId,
          attackerRolls: b.attackerDice,
          defenderRolls: b.defenderDice,
          attackerTotal: aTotal,
          defenderTotal: dTotal,
          attackerWins: b.attackerWins,
        );

        _battleController.add(result);
        _battleEventController.add(
          BattleEvent(
            result: result,
            attackerId: b.attackerTerritoryId,
            defenderId: b.defenderTerritoryId,
            attackerPlayerIndex: b.attackerPlayerIndex,
            defenderPlayerIndex: b.defenderPlayerIndex,
            attackerDiceCountBefore: b.attackerDice.length,
            defenderDiceCountBefore: b.defenderDice.length,
            turnNumber: state.turnNumber,
          ),
        );
      }),
    );

    _subscriptions.add(
      socketService.turnChangedStream.listen((TurnChangedPayload t) {
        _turnChangedController.add(
          TurnChangedEvent(
            previousPlayerIndex: t.previousPlayerIndex,
            currentPlayerIndex: t.nextPlayerIndex,
            turnNumber: t.turnNumber,
            bonusDice: t.reinforcementDice,
          ),
        );
      }),
    );

    _subscriptions.add(
      socketService.turnTimerStream.listen((int seconds) {
        _turnTimerController.add(seconds);
      }),
    );

    _subscriptions.add(
      socketService.allianceProposalStream.listen((AllianceProposalPayload p) {
        _allianceProposalController.add(
          AllianceProposal(
            proposalId: p.proposalId,
            fromPlayer: p.fromPlayer,
            toPlayer: p.toPlayer,
          ),
        );
      }),
    );

    _subscriptions.add(
      socketService.errorStream.listen((String error) {
        _toastController.add(error);
        _toastEventController.add(ToastEvent(message: error, type: ToastType.warning));
      }),
    );
  }

  @override
  void selectTerritory(int territoryId) {
    if (!isHumanTurn) return;

    final GameState current = state;
    final Territory? target = current.territories
        .where((Territory t) => t.id == territoryId)
        .firstOrNull;
    if (target == null) return;

    final int? selected = current.selectedTerritoryId;

    if (selected == null) {
      if (target.ownerIndex == _localPlayerIndex && target.diceCount > 1) {
        final Set<int> validTargets = _computeValidTargets(current, territoryId);
        _updateLocalSelection(territoryId, validTargets);
      }
    } else {
      if (current.highlightedTargetIds.contains(territoryId)) {
        executeAttack(selected, territoryId);
      } else if (selected == territoryId) {
        _updateLocalSelection(null, <int>{});
      } else if (target.ownerIndex == _localPlayerIndex && target.diceCount > 1) {
        final Set<int> validTargets = _computeValidTargets(current, territoryId);
        _updateLocalSelection(territoryId, validTargets);
      } else {
        _updateLocalSelection(null, <int>{});
      }
    }
  }

  Set<int> _computeValidTargets(GameState s, int attackerId) {
    final Territory? attacker = s.territories
        .where((Territory t) => t.id == attackerId)
        .firstOrNull;
    if (attacker == null) return <int>{};

    final Set<int> targets = <int>{};
    for (final int neighborId in attacker.neighbors) {
      final Territory? neighbor = s.territories
          .where((Territory t) => t.id == neighborId)
          .firstOrNull;
      if (neighbor != null && neighbor.ownerIndex != _localPlayerIndex) {
        final bool isAllied = s.allianceState?.areAllied(attacker.ownerIndex, neighbor.ownerIndex) ?? false;
        if (!isAllied) {
          targets.add(neighborId);
        }
      }
    }
    return targets;
  }

  void _updateLocalSelection(int? selectedId, Set<int> targets) {
    _stateNotifier.value = state.copyWith(
      selectedTerritoryId: selectedId,
      highlightedTargetIds: targets,
    );
  }

  @override
  Future<bool> executeAttack(int fromId, int toId) async {
    _updateLocalSelection(null, <int>{});
    final SocketAckResult ack = await socketService.attack(fromId, toId);
    if (!ack.success && ack.errorMessage != null) {
      _toastController.add(ack.errorMessage!);
      _toastEventController.add(ToastEvent(message: ack.errorMessage!, type: ToastType.warning));
    }
    return ack.success;
  }

  @override
  Future<void> endTurn() async {
    _updateLocalSelection(null, <int>{});
    await socketService.endTurn();
  }

  @override
  bool canUndo() => false;

  @override
  Future<bool> undo() async {
    final SocketAckResult ack = await socketService.undo();
    return ack.success;
  }

  @override
  Future<void> surrender() async {
    _updateLocalSelection(null, <int>{});
    await socketService.surrender();
  }

  @override
  Future<bool> usePowerUp(
    PowerUpType type,
    int targetId, {
    int? sourceId,
    int diceCount = 1,
  }) async {
    final SocketAckResult ack = await socketService.usePowerUp(type.name, targetId, sourceId);
    if (!ack.success && ack.errorMessage != null) {
      _toastController.add(ack.errorMessage!);
      _toastEventController.add(ToastEvent(message: ack.errorMessage!, type: ToastType.warning));
    }
    return ack.success;
  }

  @override
  Future<bool> proposeAlliance(int targetPlayerIndex) async {
    final SocketAckResult ack = await socketService.proposeAlliance(targetPlayerIndex);
    if (!ack.success && ack.errorMessage != null) {
      _toastController.add(ack.errorMessage!);
      _toastEventController.add(ToastEvent(message: ack.errorMessage!, type: ToastType.warning));
    }
    return ack.success;
  }

  @override
  Future<void> respondAlliance(String proposalId, bool accept) async {
    await socketService.respondAlliance(proposalId, accept);
  }

  @override
  void setGameSpeed(GameSpeed speed) {
    _gameSpeed = speed;
  }

  @override
  void start() {
    // Online matches are started by host via server
  }

  @override
  void pause() {
    // Online matches run in real time
  }

  @override
  void resume() {
    // Online matches run in real time
  }

  @override
  void dispose() {
    for (final StreamSubscription<dynamic> sub in _subscriptions) {
      sub.cancel();
    }
    _subscriptions.clear();

    _battleController.close();
    _battleEventController.close();
    _turnChangedController.close();
    _gameOverController.close();
    _toastController.close();
    _toastEventController.close();
    _turnTimerController.close();
    _allianceProposalController.close();
    _stateNotifier.dispose();
  }
}
