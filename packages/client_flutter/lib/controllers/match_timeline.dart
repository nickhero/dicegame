import 'dart:math' as math;

import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';

/// Immutable telemetry record of a single battle during a match.
class BattleRecord {
  const BattleRecord({
    required this.attackerTerritoryId,
    required this.defenderTerritoryId,
    required this.attackerPlayerId,
    required this.defenderPlayerId,
    required this.attackerDice,
    required this.defenderDice,
    required this.oddsBeforeRoll,
    required this.attackerWon,
    required this.attackerTotal,
    required this.defenderTotal,
    required this.round,
    this.attackerHadCharge = false,
    this.defenderHadShield = false,
  });

  final int attackerTerritoryId;
  final int defenderTerritoryId;
  final int attackerPlayerId;
  final int defenderPlayerId;
  final int attackerDice;
  final int defenderDice;
  final double oddsBeforeRoll;
  final bool attackerWon;
  final int attackerTotal;
  final int defenderTotal;
  final int round;
  final bool attackerHadCharge;
  final bool defenderHadShield;

  /// A "David win" is an attacker with 1–2 dice defeating a defender with 7–8 dice.
  bool get isDavidWin =>
      attackerWon && attackerDice <= 2 && defenderDice >= 7;
}

/// Summary of the largest territory swing for a player in a single round.
class SwingRecord {
  const SwingRecord({
    required this.round,
    required this.playerId,
    required this.delta,
  });

  final int round;
  final int playerId;
  final int delta;
}

/// Pure-Dart match telemetry recorder for post-game graphs and medals (Ticket 03.6).
class MatchTimeline {
  MatchTimeline([GameState? initialState]) {
    if (initialState != null) {
      recordInitialState(initialState);
    }
  }

  final List<List<int>> _territoriesPerRound = <List<int>>[];
  final List<List<int>> _dicePerRound = <List<int>>[];
  final List<BattleRecord> _battles = <BattleRecord>[];
  final List<(int, int)> _eliminations = <(int, int)>[];
  final Map<int, int> _peakLcc = <int, int>{};
  final Map<int, int> _conquestsByPlayer = <int, int>{};
  final Map<int, int> _defensesByPlayer = <int, int>{};
  final Set<int> _recordedEliminations = <int>{};

  int _totalTurns = 0;

  /// Snapshot of territory counts per round (`[roundIndex][playerIndex]`).
  List<List<int>> get territoriesPerRound =>
      List<List<int>>.unmodifiable(_territoriesPerRound);

  /// Snapshot of total dice counts per round (`[roundIndex][playerIndex]`).
  List<List<int>> get dicePerRound =>
      List<List<int>>.unmodifiable(_dicePerRound);

  /// Chronological list of all battles fought during the match.
  List<BattleRecord> get battles => List<BattleRecord>.unmodifiable(_battles);

  /// List of `(playerId, round)` elimination records.
  List<(int, int)> get eliminations =>
      List<(int, int)>.unmodifiable(_eliminations);

  /// Peak Largest Connected Component (LCC) achieved by each player.
  Map<int, int> get peakLcc => Map<int, int>.unmodifiable(_peakLcc);

  /// Total individual player turns completed in the match.
  int get totalTurns => _totalTurns;

  /// Records the initial board state (round 0 baseline).
  void recordInitialState(GameState state) {
    _territoriesPerRound.clear();
    _dicePerRound.clear();
    _battles.clear();
    _eliminations.clear();
    _peakLcc.clear();
    _conquestsByPlayer.clear();
    _defensesByPlayer.clear();
    _recordedEliminations.clear();
    _totalTurns = 0;

    for (final Player p in state.players) {
      _peakLcc[p.id] = 0;
      _conquestsByPlayer[p.id] = 0;
      _defensesByPlayer[p.id] = 0;
    }

    _updatePeakLcc(state);
    recordRoundSnapshot(state);
  }

  /// Records a completed battle and checks for newly eliminated players.
  void recordBattle(BattleEvent event, GameState stateAfter) {
    final double odds = estimateWinProbability(
      event.attackerDiceCountBefore,
      event.defenderDiceCountBefore,
      attackerPowerUp: event.attackerHadCharge ? PowerUpType.charge : null,
      defenderPowerUp: event.defenderHadShield ? PowerUpType.shield : null,
    );

    final BattleRecord record = BattleRecord(
      attackerTerritoryId: event.attackerId,
      defenderTerritoryId: event.defenderId,
      attackerPlayerId: event.attackerPlayerIndex,
      defenderPlayerId: event.defenderPlayerIndex,
      attackerDice: event.attackerDiceCountBefore,
      defenderDice: event.defenderDiceCountBefore,
      oddsBeforeRoll: odds,
      attackerWon: event.attackerWon,
      attackerTotal: event.attackerTotal,
      defenderTotal: event.defenderTotal,
      round: event.turnNumber,
      attackerHadCharge: event.attackerHadCharge,
      defenderHadShield: event.defenderHadShield,
    );
    _battles.add(record);

    if (event.attackerWon) {
      _conquestsByPlayer[event.attackerPlayerIndex] =
          (_conquestsByPlayer[event.attackerPlayerIndex] ?? 0) + 1;
    } else {
      _defensesByPlayer[event.defenderPlayerIndex] =
          (_defensesByPlayer[event.defenderPlayerIndex] ?? 0) + 1;
    }

    _updatePeakLcc(stateAfter);
    _checkEliminations(stateAfter);
    if (stateAfter.phase == GamePhase.gameOver) {
      _totalTurns++;
      recordRoundSnapshot(stateAfter);
    }
  }

  /// Increments turn count and snapshots round metrics when the round advances.
  void recordTurnEnd(
    GameState stateAfter, {
    required bool roundAdvanced,
  }) {
    _totalTurns++;
    _updatePeakLcc(stateAfter);
    _checkEliminations(stateAfter);
    if (roundAdvanced) {
      recordRoundSnapshot(stateAfter);
    }
  }

  /// Captures a per-player territory and dice snapshot for the current round.
  void recordRoundSnapshot(GameState state) {
    final int playerCount = state.players.length;
    final List<int> territories = List<int>.filled(playerCount, 0);
    final List<int> dice = List<int>.filled(playerCount, 0);

    for (final Territory t in state.territories) {
      if (t.ownerIndex >= 0 && t.ownerIndex < playerCount) {
        territories[t.ownerIndex]++;
        dice[t.ownerIndex] += t.diceCount;
      }
    }

    _territoriesPerRound.add(List<int>.unmodifiable(territories));
    _dicePerRound.add(List<int>.unmodifiable(dice));
    _updatePeakLcc(state);
  }

  /// Explicitly records a player elimination at [round].
  void recordElimination(int playerId, int round) {
    if (_recordedEliminations.add(playerId)) {
      _eliminations.add((playerId, round));
    }
  }

  void _checkEliminations(GameState state) {
    for (final Player p in state.players) {
      if (!p.isAlive && !_recordedEliminations.contains(p.id)) {
        recordElimination(p.id, state.turnNumber);
      }
    }
  }

  void _updatePeakLcc(GameState state) {
    for (final Player p in state.players) {
      final List<int> ownedIds = <int>[
        for (final Territory t in state.territories)
          if (t.ownerIndex == p.id) t.id,
      ];
      if (ownedIds.isEmpty) continue;
      final int lcc = largestContiguousGroup(ownedIds, state.adjacency);
      final int prevPeak = _peakLcc[p.id] ?? 0;
      if (lcc > prevPeak) {
        _peakLcc[p.id] = lcc;
      }
    }
  }

  /// Player with the highest number of successful conquests (`(playerId, count)`).
  ({int playerId, int count})? get mostConquests {
    int? bestPlayer;
    int bestCount = 0;
    for (final MapEntry<int, int> entry in _conquestsByPlayer.entries) {
      if (entry.value > bestCount) {
        bestCount = entry.value;
        bestPlayer = entry.key;
      }
    }
    if (bestPlayer == null) return null;
    return (playerId: bestPlayer, count: bestCount);
  }

  /// Player with the highest number of successful defenses (`(playerId, count)`).
  ({int playerId, int count})? get mostDefenses {
    int? bestPlayer;
    int bestCount = 0;
    for (final MapEntry<int, int> entry in _defensesByPlayer.entries) {
      if (entry.value > bestCount) {
        bestCount = entry.value;
        bestPlayer = entry.key;
      }
    }
    if (bestPlayer == null) return null;
    return (playerId: bestPlayer, count: bestCount);
  }

  /// Winning battle with the lowest pre-roll win probability.
  BattleRecord? get lowestOddsWin {
    BattleRecord? lowest;
    for (final BattleRecord b in _battles) {
      if (!b.attackerWon) continue;
      if (lowest == null || b.oddsBeforeRoll < lowest.oddsBeforeRoll) {
        lowest = b;
      }
    }
    return lowest;
  }

  /// All "David vs. Goliath" wins (1–2 attacker dice defeating 7–8 defender dice).
  List<BattleRecord> get davidWins => <BattleRecord>[
        for (final BattleRecord b in _battles)
          if (b.isDavidWin) b,
      ];

  /// Round with the largest single-player territory count change (positive or negative).
  SwingRecord? get biggestSwingRound {
    if (_territoriesPerRound.length < 2) return null;
    SwingRecord? best;
    for (int r = 1; r < _territoriesPerRound.length; r++) {
      final List<int> prev = _territoriesPerRound[r - 1];
      final List<int> curr = _territoriesPerRound[r];
      final int len = math.min(prev.length, curr.length);
      for (int p = 0; p < len; p++) {
        final int delta = curr[p] - prev[p];
        if (best == null || delta.abs() > best.delta.abs()) {
          if (delta != 0) {
            best = SwingRecord(round: r, playerId: p, delta: delta);
          }
        }
      }
    }
    return best;
  }
}
