import 'dart:async';

import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/controllers/local_ai_turn_runner.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/game_rules.dart' as engine;
import 'package:client_flutter/game/engine/game_state_snapshot.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/power_ups.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter/foundation.dart';

/// Offline match orchestrator implementing [GameController] (Ticket 03.2).
///
/// Manages human territory selection, move validation, battle resolution,
/// LCC bonus dice distribution, undo snapshots, alliances, power-ups,
/// match telemetry ([MatchTimeline]), and asynchronous AI turns via
/// [LocalAITurnRunner].
class LocalGameController extends GameController {
  LocalGameController({
    required GameState initialState,
    int? localPlayerIndex = 0,
    SeededRandom? rng,
    bool? undoEnabled,
    GameSpeed? initialSpeed,
    this.callbacks = const GameControllerCallbacks(),
    MatchTimeline? timeline,
  })  : _state = initialState,
        _stateNotifier = ValueNotifier<GameState>(initialState),
        _localPlayerIndex = localPlayerIndex,
        _rng = rng ?? SeededRandom(initialState.seed),
        _undoEnabled = undoEnabled ?? initialState.config.undoEnabled,
        _gameSpeed = initialSpeed ?? initialState.config.speed,
        _timeline = timeline ?? MatchTimeline(initialState) {
    _aiRunner = LocalAITurnRunner(
      controller: this,
      onAIAction: callbacks.onAIAction,
      onAISurrender: _handleAISurrender,
      onEvaluateAlliances: _evaluateAIAlliances,
    );
  }

  /// Creates and initializes a new offline match from [config].
  factory LocalGameController.fromConfig(
    GameConfig config, {
    int? localPlayerIndex,
    int? seedOverride,
    GameSpeed? initialSpeed,
    GameControllerCallbacks callbacks = const GameControllerCallbacks(),
    MatchTimeline? timeline,
  }) {
    final int seed = seedOverride ??
        (config.mapSeed != null && config.mapSeed!.isNotEmpty
            ? config.mapSeed.hashCode.abs() + 1
            : 1);
    final SeededRandom rng = SeededRandom(seed);
    final GeneratedMap map = generateMap(
      config.territoryCount,
      rng,
      gridType: config.gridType,
      shape: config.mapShape,
    );
    assignTerritories(
      map.territories,
      config.playerCount,
      rng,
    );

    final int? effectiveLocalIndex =
        config.spectatorMode ? null : (localPlayerIndex ?? 0);

    final List<Player> players = <Player>[];
    int aiIndex = 0;
    for (int i = 0; i < config.playerCount; i++) {
      final bool isHuman =
          effectiveLocalIndex != null && i == effectiveLocalIndex;
      final int color = playerColors[i % playerColors.length];
      if (isHuman) {
        players.add(
          Player.create(
            id: i,
            name: 'Player ${i + 1}',
            isHuman: true,
            color: color,
          ),
        );
      } else {
        final AIPersonalityType personality =
            aiIndex < config.aiPersonalities.length &&
                    config.aiPersonalities[aiIndex] != null
                ? config.aiPersonalities[aiIndex]!
                : AIPersonalityType.balanced;
        aiIndex++;
        players.add(
          Player.create(
            id: i,
            name: 'AI ${i + 1}',
            isHuman: false,
            color: color,
            personality: personality,
          ),
        );
      }
    }

    final AllianceState? allianceState =
        config.alliances ? createAllianceState(config.playerCount) : null;

    final GameState initialState = GameState.initial(
      territories: map.territories,
      players: players,
      adjacency: map.adjacency,
      seed: seed,
      config: config,
      powerUpsEnabled: config.powerUps,
      allianceState: allianceState,
    );

    if (config.powerUps) {
      engine.spawnPowerUp(initialState, rng);
    }

    return LocalGameController(
      initialState: initialState,
      localPlayerIndex: effectiveLocalIndex,
      rng: rng,
      undoEnabled: config.undoEnabled,
      initialSpeed: initialSpeed ?? config.speed,
      callbacks: callbacks,
      timeline: timeline,
    );
  }

  /// Optional callback listeners mirroring TypeScript `GameControllerEvents`.
  final GameControllerCallbacks callbacks;

  GameState _state;
  final ValueNotifier<GameState> _stateNotifier;
  final int? _localPlayerIndex;
  final SeededRandom _rng;
  final bool _undoEnabled;
  GameSpeed _gameSpeed;
  final MatchTimeline _timeline;
  final SnapshotStack _snapshotStack = SnapshotStack();
  final Map<int, int> _proposalCooldowns = <int, int>{};

  late final LocalAITurnRunner _aiRunner;

  final StreamController<BattleResult> _battleController =
      StreamController<BattleResult>.broadcast();
  final StreamController<BattleEvent> _battleEventController =
      StreamController<BattleEvent>.broadcast();
  final StreamController<TurnChangedEvent> _turnChangedController =
      StreamController<TurnChangedEvent>.broadcast();
  final StreamController<GameOverEvent> _gameOverController =
      StreamController<GameOverEvent>.broadcast();
  final StreamController<String> _toastController =
      StreamController<String>.broadcast();
  final StreamController<ToastEvent> _toastEventController =
      StreamController<ToastEvent>.broadcast();
  final StreamController<int> _turnTimerController =
      StreamController<int>.broadcast();
  final StreamController<AllianceProposal> _allianceProposalController =
      StreamController<AllianceProposal>.broadcast();

  Timer? _turnTimer;
  bool _inAILoop = false;
  bool _disposed = false;

  @override
  bool get isOnline => false;

  @override
  ValueListenable<GameState> get stateListenable => _stateNotifier;

  @override
  GameState get state => _state;

  @override
  int? get localPlayerIndex => _localPlayerIndex;

  @override
  GameSpeed get gameSpeed => _gameSpeed;

  /// Match telemetry recorder tracking per-round stats, battles, and medals.
  MatchTimeline get timeline => _timeline;

  /// Underlying [LocalAITurnRunner] instance.
  LocalAITurnRunner get aiRunner => _aiRunner;

  /// Whether an AI turn is currently executing.
  bool isAITurnRunning() => _aiRunner.isRunning;

  @override
  Stream<BattleResult> get battleStream => _battleController.stream;

  @override
  Stream<BattleEvent> get battleEventStream => _battleEventController.stream;

  @override
  Stream<TurnChangedEvent> get turnChangedStream =>
      _turnChangedController.stream;

  @override
  Stream<GameOverEvent> get gameOverStream => _gameOverController.stream;

  @override
  Stream<String> get toastStream => _toastController.stream;

  @override
  Stream<ToastEvent> get toastEventStream => _toastEventController.stream;

  @override
  Stream<int> get turnTimerStream => _turnTimerController.stream;

  @override
  Stream<AllianceProposal> get allianceProposalStream =>
      _allianceProposalController.stream;

  bool get _isHumanTurn =>
      _localPlayerIndex != null &&
      _state.phase != GamePhase.gameOver &&
      !_state.activePlayer.isAI &&
      !_aiRunner.isRunning;

  @override
  bool get isHumanTurn => _isHumanTurn;

  @override
  void start() {
    if (_disposed || _state.phase == GamePhase.gameOver) return;
    if (_state.activePlayer.isAI) {
      unawaited(_runAITurnsIfNeeded());
    }
  }

  @override
  void pause() {
    _aiRunner.pause();
    _stopTurnTimer();
  }

  @override
  void resume() {
    _aiRunner.resume();
    if (_disposed || _state.phase == GamePhase.gameOver) return;
    if (_state.activePlayer.isAI && !_aiRunner.isRunning) {
      unawaited(_runAITurnsIfNeeded());
    }
  }

  @override
  void setGameSpeed(GameSpeed speed) {
    _gameSpeed = speed;
  }

  @override
  void selectTerritory(int territoryId) {
    if (_disposed || !_isHumanTurn) return;
    if (territoryId < 0 || territoryId >= _state.territories.length) return;

    final int? currentlySelected = _state.selectedTerritoryId;

    if (currentlySelected != null) {
      if (territoryId == currentlySelected) {
        final GameState next = _state.copyWith(
          selectedTerritoryId: null,
          highlightedTargetIds: <int>{},
          phase: GamePhase.selectingAttacker,
        );
        _emitState(next);
        return;
      }

      if (_state.highlightedTargetIds.contains(territoryId)) {
        unawaited(executeAttack(currentlySelected, territoryId));
        return;
      }

      if (_canSelectAsAttacker(_state, territoryId)) {
        final Set<int> targets = _computeValidTargets(_state, territoryId);
        final GameState next = _state.copyWith(
          selectedTerritoryId: territoryId,
          highlightedTargetIds: targets,
          phase: targets.isNotEmpty
              ? GamePhase.selectingDefender
              : GamePhase.selectingAttacker,
        );
        _emitState(next);
        return;
      }

      final GameState next = _state.copyWith(
        selectedTerritoryId: null,
        highlightedTargetIds: <int>{},
        phase: GamePhase.selectingAttacker,
      );
      _emitState(next);
      return;
    }

    if (_canSelectAsAttacker(_state, territoryId)) {
      final Set<int> targets = _computeValidTargets(_state, territoryId);
      final GameState next = _state.copyWith(
        selectedTerritoryId: territoryId,
        highlightedTargetIds: targets,
        phase: targets.isNotEmpty
            ? GamePhase.selectingDefender
            : GamePhase.selectingAttacker,
      );
      _emitState(next);
    }
  }

  bool _canSelectAsAttacker(GameState state, int territoryId) {
    if (territoryId < 0 || territoryId >= state.territories.length) {
      return false;
    }
    final Territory territory = state.territories[territoryId];
    return territory.ownerIndex == state.currentPlayerIndex &&
        territory.diceCount >= 2;
  }

  Set<int> _computeValidTargets(GameState state, int fromId) {
    if (!_canSelectAsAttacker(state, fromId)) return <int>{};
    final Territory attacker = state.territories[fromId];
    final Set<int> targets = <int>{};
    for (final int neighborId in attacker.neighbors) {
      if (engine.canAttack(
        state,
        fromId,
        neighborId,
        checkAlliances: true,
      )) {
        targets.add(neighborId);
      }
    }
    return targets;
  }

  @override
  Future<bool> executeAttack(int fromId, int toId) async {
    if (_disposed || _state.phase == GamePhase.gameOver) return false;

    final bool isActiveAI = _state.activePlayer.isAI;
    if (isActiveAI) {
      if (!_aiRunner.isRunning) return false;
    } else {
      if (_localPlayerIndex == null) return false;
    }

    if (!engine.canAttack(
      _state,
      fromId,
      toId,
      checkAlliances: !isActiveAI,
    )) {
      return false;
    }

    if (!isActiveAI && _undoEnabled) {
      _snapshotStack.push(_state, _rng);
    }

    final GameState next = _state.copyWith();
    final Territory attackerBefore = next.territories[fromId];
    final Territory defenderBefore = next.territories[toId];
    final int attackerOwner = attackerBefore.ownerIndex;
    final int defenderOwner = defenderBefore.ownerIndex;
    final int attackerDiceBefore = attackerBefore.diceCount;
    final int defenderDiceBefore = defenderBefore.diceCount;
    final bool attackerHadCharge =
        next.powerUpsEnabled && attackerBefore.powerUp == PowerUpType.charge;
    final bool defenderHadShield =
        next.powerUpsEnabled && defenderBefore.powerUp == PowerUpType.shield;

    // Handle AI alliance betrayal if attacking an allied territory.
    if (isActiveAI &&
        next.allianceState != null &&
        areAllied(next.allianceState!, attackerOwner, defenderOwner)) {
      breakAlliance(next.allianceState!, attackerOwner, defenderOwner);
      final String msg =
          '${next.players[attackerOwner].name} broke alliance with ${next.players[defenderOwner].name}!';
      _emitToast(msg, ToastType.warning);
      callbacks.onEventLog?.call(msg, next.players[attackerOwner].color);
    }

    final BattleResult result = engine.executeAttack(
      next,
      fromId,
      toId,
      random: _rng,
    );

    // Update territory selection state for human turns.
    if (!isActiveAI && next.phase != GamePhase.gameOver) {
      if (result.attackerWins && next.territories[toId].diceCount >= 2) {
        final Set<int> nextTargets = _computeValidTargets(next, toId);
        if (nextTargets.isNotEmpty) {
          next.selectedTerritoryId = toId;
          next.highlightedTargetIds = nextTargets;
          next.phase = GamePhase.selectingDefender;
        } else {
          next.selectedTerritoryId = null;
          next.highlightedTargetIds = <int>{};
          next.phase = GamePhase.selectingAttacker;
        }
      } else if (next.territories[fromId].diceCount >= 2) {
        final Set<int> nextTargets = _computeValidTargets(next, fromId);
        if (nextTargets.isNotEmpty) {
          next.selectedTerritoryId = fromId;
          next.highlightedTargetIds = nextTargets;
          next.phase = GamePhase.selectingDefender;
        } else {
          next.selectedTerritoryId = null;
          next.highlightedTargetIds = <int>{};
          next.phase = GamePhase.selectingAttacker;
        }
      } else {
        next.selectedTerritoryId = null;
        next.highlightedTargetIds = <int>{};
        next.phase = GamePhase.selectingAttacker;
      }
    } else {
      next.selectedTerritoryId = null;
      next.highlightedTargetIds = <int>{};
    }

    final BattleEvent battleEvent = BattleEvent(
      result: result,
      attackerId: fromId,
      defenderId: toId,
      attackerPlayerIndex: attackerOwner,
      defenderPlayerIndex: defenderOwner,
      attackerDiceCountBefore: attackerDiceBefore,
      defenderDiceCountBefore: defenderDiceBefore,
      turnNumber: next.turnNumber,
      attackerHadCharge: attackerHadCharge,
      defenderHadShield: defenderHadShield,
    );

    _timeline.recordBattle(battleEvent, next);
    _emitState(next, animated: true);

    if (!_battleController.isClosed) {
      _battleController.add(result);
    }
    if (!_battleEventController.isClosed) {
      _battleEventController.add(battleEvent);
    }
    if (callbacks.onBattleResult != null) {
      await callbacks.onBattleResult!(battleEvent);
    }

    if (next.phase == GamePhase.gameOver) {
      _handleGameOver(next);
    }

    return true;
  }

  @override
  Future<void> endTurn() async {
    if (_disposed || _state.phase == GamePhase.gameOver) return;
    if (_state.activePlayer.isAI && !_aiRunner.isRunning) return;

    _stopTurnTimer();
    _snapshotStack.clear();

    final GameState next = _state.copyWith(
      selectedTerritoryId: null,
      highlightedTargetIds: <int>{},
    );

    final int prevPlayerIndex = next.currentPlayerIndex;
    final int prevTurnNumber = next.turnNumber;

    final List<int> playerTerritoryIds = <int>[
      for (final Territory t in next.territories)
        if (t.ownerIndex == prevPlayerIndex) t.id,
    ];
    final int bonusDice = largestContiguousGroup(
      playerTerritoryIds,
      next.adjacency,
    );

    final Map<int, int> diceBefore = <int, int>{
      for (final Territory t in next.territories)
        if (t.ownerIndex == prevPlayerIndex) t.id: t.diceCount,
    };

    final engine.EndTurnResult turnResult = engine.endTurn(next, _rng);

    final Map<int, int> deltas = <int, int>{};
    for (final Territory t in next.territories) {
      if (t.ownerIndex == prevPlayerIndex) {
        final int before = diceBefore[t.id] ?? 0;
        final int delta = t.diceCount - before;
        if (delta > 0) {
          deltas[t.id] = delta;
        }
      }
    }

    final bool roundAdvanced = next.turnNumber > prevTurnNumber;
    if (roundAdvanced && next.allianceState != null) {
      final AllianceTickResult tickResult = tickAlliances(
        next.allianceState!,
        next,
        _rng,
      );
      for (final AllianceProposal proposal in tickResult.newProposals) {
        if (_localPlayerIndex != null &&
            proposal.toPlayer == _localPlayerIndex) {
          if (!_allianceProposalController.isClosed) {
            _allianceProposalController.add(proposal);
          }
          callbacks.onAllianceProposal?.call(proposal);
        }
      }
    }

    _timeline.recordTurnEnd(next, roundAdvanced: roundAdvanced);

    final TurnChangedEvent turnEvent = TurnChangedEvent(
      previousPlayerIndex: prevPlayerIndex,
      currentPlayerIndex: next.currentPlayerIndex,
      turnNumber: next.turnNumber,
      bonusDice: bonusDice,
      distribution: DiceDistributionData(
        playerId: prevPlayerIndex,
        deltas: deltas,
        totalBonus: bonusDice,
      ),
      powerUpSpawns: turnResult.spawn != null
          ? <engine.PowerUpSpawnInfo>[turnResult.spawn!]
          : const <engine.PowerUpSpawnInfo>[],
    );

    _emitState(next, animated: true);

    if (!_turnChangedController.isClosed) {
      _turnChangedController.add(turnEvent);
    }
    callbacks.onTurnChanged?.call(turnEvent);

    if (next.phase == GamePhase.gameOver) {
      _handleGameOver(next);
      return;
    }

    if (next.activePlayer.isAI) {
      unawaited(_runAITurnsIfNeeded());
    }
  }

  @override
  bool canUndo() {
    if (_disposed || !_undoEnabled) return false;
    if (_state.phase == GamePhase.gameOver) return false;
    if (_state.activePlayer.isAI || _aiRunner.isRunning) return false;
    return _snapshotStack.canUndo;
  }

  @override
  Future<bool> undo() async {
    if (!canUndo()) return false;

    final GameState next = _state.copyWith(
      selectedTerritoryId: null,
      highlightedTargetIds: <int>{},
    );
    if (!_snapshotStack.restore(next, _rng)) {
      return false;
    }

    _emitState(next);
    callbacks.onEventLog?.call('Attack undone', next.activePlayer.color);
    return true;
  }

  @override
  Future<void> surrender() async {
    if (_disposed || _state.phase == GamePhase.gameOver) return;
    final int surrenderingPlayerId =
        _localPlayerIndex ?? _state.currentPlayerIndex;
    if (surrenderingPlayerId < 0 ||
        surrenderingPlayerId >= _state.players.length) {
      return;
    }
    if (!_state.players[surrenderingPlayerId].isAlive) return;

    _stopTurnTimer();
    _snapshotStack.clear();

    final GameState next = _state.copyWith(
      selectedTerritoryId: null,
      highlightedTargetIds: <int>{},
    );

    engine.distributeSurrenderedTerritories(next, surrenderingPlayerId);
    _timeline.recordElimination(surrenderingPlayerId, next.turnNumber);

    final String msg =
        '${next.players[surrenderingPlayerId].name} surrendered!';
    _emitToast(msg, ToastType.info);
    callbacks.onEventLog?.call(
      msg,
      next.players[surrenderingPlayerId].color,
    );

    if (next.phase == GamePhase.gameOver) {
      _emitState(next, animated: true);
      _handleGameOver(next);
      return;
    }

    _emitState(next, animated: true);

    if (next.currentPlayerIndex == surrenderingPlayerId) {
      await endTurn();
    }
  }

  Future<bool> _handleAISurrender(int aiPlayerId) async {
    if (_disposed || _state.phase == GamePhase.gameOver) return false;
    final GameState next = _state.copyWith(
      selectedTerritoryId: null,
      highlightedTargetIds: <int>{},
    );

    engine.distributeSurrenderedTerritories(next, aiPlayerId);
    _timeline.recordElimination(aiPlayerId, next.turnNumber);

    final String msg =
        '${next.players[aiPlayerId].name} surrendered — territories redistributed!';
    _emitToast(msg, ToastType.info);
    callbacks.onEventLog?.call(msg, next.players[aiPlayerId].color);
    callbacks.onAIAction?.call(
      AIActionEvent(
        playerIndex: aiPlayerId,
        actionType: 'surrender',
      ),
    );

    if (next.phase == GamePhase.gameOver) {
      _emitState(next, animated: true);
      _handleGameOver(next);
      return true;
    }

    _emitState(next, animated: true);
    await endTurn();
    return true;
  }

  @override
  Future<bool> usePowerUp(
    PowerUpType type,
    int targetId, {
    int? sourceId,
    int diceCount = 1,
  }) async {
    if (_disposed || _state.phase == GamePhase.gameOver) return false;
    final bool isActiveAI = _state.activePlayer.isAI;
    if (isActiveAI && !_aiRunner.isRunning) return false;
    if (!isActiveAI && _localPlayerIndex == null) return false;

    final int playerId = _state.currentPlayerIndex;
    final GameState next = _state.copyWith();

    bool applied = false;
    if (type == PowerUpType.reinforce) {
      if (targetId >= 0 &&
          targetId < next.territories.length &&
          next.territories[targetId].ownerIndex == playerId) {
        applied = useReinforce(targetId, next);
      }
    } else if (type == PowerUpType.fortify) {
      final int fromId = sourceId ?? _state.selectedTerritoryId ?? -1;
      if (fromId >= 0 &&
          fromId < next.territories.length &&
          next.territories[fromId].ownerIndex == playerId) {
        applied = useFortify(fromId, targetId, diceCount, next);
      }
    }

    if (!applied) return false;

    _emitState(next, animated: true);
    final String msg =
        '${next.players[playerId].name} used ${type.name} on territory #$targetId';
    callbacks.onEventLog?.call(msg, next.players[playerId].color);
    return true;
  }

  @override
  Future<bool> proposeAlliance(int targetPlayerIndex) async {
    if (_disposed || _state.phase == GamePhase.gameOver) return false;
    final AllianceState? allianceState = _state.allianceState;
    if (allianceState == null) return false;

    final int fromPlayer = _localPlayerIndex ?? _state.currentPlayerIndex;
    if (fromPlayer == targetPlayerIndex) return false;
    if (targetPlayerIndex < 0 || targetPlayerIndex >= _state.players.length) {
      return false;
    }

    if (areAllied(allianceState, fromPlayer, targetPlayerIndex)) {
      _emitToast('Already allied with that player', ToastType.info);
      return false;
    }

    final int? lastProposedTurn = _proposalCooldowns[fromPlayer];
    if (lastProposedTurn != null &&
        _state.turnNumber - lastProposedTurn < 3) {
      _emitToast(
        'Wait before proposing another alliance (cooldown)',
        ToastType.info,
      );
      return false;
    }

    final GameState next = _state.copyWith();
    final AllianceState nextAlliance = next.allianceState!;
    _proposalCooldowns[fromPlayer] = next.turnNumber;

    final Player target = next.players[targetPlayerIndex];
    final AllianceProposal proposal = AllianceProposal(
      proposalId: '$fromPlayer-$targetPlayerIndex-${next.turnNumber}',
      fromPlayer: fromPlayer,
      toPlayer: targetPlayerIndex,
      createdTurn: next.turnNumber,
      duration: defaultAllianceDuration,
    );

    if (!target.isAI) {
      nextAlliance.proposals.add(proposal);
      _emitState(next);
      if (!_allianceProposalController.isClosed) {
        _allianceProposalController.add(proposal);
      }
      callbacks.onAllianceProposal?.call(proposal);
      return true;
    }

    final bool accepted = aiWouldAcceptProposal(
      nextAlliance,
      next,
      proposal,
    );
    if (accepted) {
      formAlliance(
        nextAlliance,
        fromPlayer,
        targetPlayerIndex,
        next.turnNumber,
      );
      if (next.selectedTerritoryId != null) {
        next.highlightedTargetIds =
            _computeValidTargets(next, next.selectedTerritoryId!);
      }
      final String msg = 'Alliance formed with ${target.name} for 5 turns!';
      _emitToast(msg, ToastType.info);
      callbacks.onEventLog?.call(msg, target.color);
      _emitState(next);
      return true;
    } else {
      final String msg = '${target.name} rejected your alliance proposal';
      _emitToast(msg, ToastType.info);
      callbacks.onEventLog?.call(msg, target.color);
      _emitState(next);
      return false;
    }
  }

  @override
  Future<void> respondAlliance(String proposalId, bool accept) async {
    if (_disposed || _state.allianceState == null) return;
    final GameState next = _state.copyWith();
    final AllianceState nextAlliance = next.allianceState!;

    final int idx = nextAlliance.proposals.indexWhere(
      (AllianceProposal p) =>
          p.proposalId == proposalId ||
          '${p.fromPlayer}-${p.toPlayer}-${p.createdTurn ?? next.turnNumber}' ==
              proposalId,
    );
    if (idx == -1) return;

    final AllianceProposal proposal = nextAlliance.proposals.removeAt(idx);
    if (accept) {
      formAlliance(
        nextAlliance,
        proposal.fromPlayer,
        proposal.toPlayer,
        next.turnNumber,
      );
      if (next.selectedTerritoryId != null) {
        next.highlightedTargetIds =
            _computeValidTargets(next, next.selectedTerritoryId!);
      }
      final Player proposer = next.players[proposal.fromPlayer];
      final String msg = 'Alliance formed with ${proposer.name}!';
      _emitToast(msg, ToastType.info);
      callbacks.onEventLog?.call(msg, proposer.color);
    }
    _emitState(next);
  }

  Future<void> _evaluateAIAlliances(int aiPlayerId) async {
    if (_disposed || _state.allianceState == null) return;
    final Player aiPlayer = _state.players[aiPlayerId];
    if (aiPlayer.personality == null) return;

    final AllianceState allianceState = _state.allianceState!;
    final AllianceProposal? proposal = generateAIProposal(
      allianceState,
      _state,
      aiPlayerId,
      aiPlayer.personality!,
      _rng,
    );
    if (proposal == null) return;

    final GameState next = _state.copyWith();
    final AllianceState nextAlliance = next.allianceState!;
    final Player targetPlayer = next.players[proposal.toPlayer];

    if (targetPlayer.isAI) {
      if (aiWouldAcceptProposal(nextAlliance, next, proposal)) {
        formAlliance(
          nextAlliance,
          aiPlayerId,
          proposal.toPlayer,
          next.turnNumber,
        );
        final String msg =
            '${aiPlayer.name} & ${targetPlayer.name} formed an alliance!';
        _emitToast(msg, ToastType.info);
        callbacks.onEventLog?.call(msg, aiPlayer.color);
      }
      _emitState(next);
    } else if (_localPlayerIndex != null &&
        proposal.toPlayer == _localPlayerIndex) {
      final AllianceProposal taggedProposal = proposal.copyWith(
        proposalId:
            proposal.proposalId ?? '$aiPlayerId-${proposal.toPlayer}-${next.turnNumber}',
        createdTurn: next.turnNumber,
      );
      nextAlliance.proposals.add(taggedProposal);
      _emitState(next);
      if (!_allianceProposalController.isClosed) {
        _allianceProposalController.add(taggedProposal);
      }
      callbacks.onAllianceProposal?.call(taggedProposal);
    }
  }

  Future<void> _runAITurnsIfNeeded() async {
    if (_inAILoop || _disposed) return;
    _inAILoop = true;
    try {
      while (!_disposed &&
          !_aiRunner.isPaused &&
          _state.phase != GamePhase.gameOver &&
          _state.activePlayer.isAI) {
        await _aiRunner.runTurn();
        if (_aiRunner.isAborted) break;
      }
    } finally {
      _inAILoop = false;
    }
  }

  void _stopTurnTimer() {
    _turnTimer?.cancel();
    _turnTimer = null;
  }

  void _handleGameOver(GameState finalState) {
    _stopTurnTimer();
    _aiRunner.abort();
    final GameOverEvent event = GameOverEvent(
      winner: finalState.winner,
      turnNumber: finalState.turnNumber,
      stats: <String, Object?>{
        'totalTurns': _timeline.totalTurns,
        'battlesCount': _timeline.battles.length,
      },
    );
    if (!_gameOverController.isClosed) {
      _gameOverController.add(event);
    }
    callbacks.onGameOver?.call(finalState.winner, stats: event.stats);
  }

  void _emitToast(String message, ToastType type) {
    if (!_toastController.isClosed) {
      _toastController.add(message);
    }
    if (!_toastEventController.isClosed) {
      _toastEventController.add(ToastEvent(message: message, type: type));
    }
    callbacks.onToast?.call(message, type);
  }

  void _emitState(GameState nextState, {bool animated = false}) {
    _state = nextState;
    if (!_disposed) {
      _stateNotifier.value = nextState;
    }
    callbacks.onStateUpdate?.call(nextState, animated: animated);
  }

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _stopTurnTimer();
    _aiRunner.abort();
    _stateNotifier.dispose();
    unawaited(_battleController.close());
    unawaited(_battleEventController.close());
    unawaited(_turnChangedController.close());
    unawaited(_gameOverController.close());
    unawaited(_toastController.close());
    unawaited(_toastEventController.close());
    unawaited(_turnTimerController.close());
    unawaited(_allianceProposalController.close());
  }
}
