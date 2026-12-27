import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Central state container for a DiceWars match.
class GameState {
  GameState({
    required List<Territory> territories,
    required List<Player> players,
    Map<int, Set<int>>? adjacency,
    this.currentPlayerIndex = 0,
    this.turnNumber = 1,
    this.phase = GamePhase.selectingAttacker,
    this.seed = 1,
    this.config = const GameConfig(),
    this.selectedTerritoryId,
    Set<int>? highlightedTargetIds,
    this.lastBattle,
    this.winner,
    Map<int, int>? consecutiveDesperate,
    bool? powerUpsEnabled,
    this.allianceState,
  })  : territories = List<Territory>.of(territories),
        players = List<Player>.of(players),
        adjacency = adjacency != null
            ? <int, Set<int>>{
                for (final MapEntry<int, Set<int>> e in adjacency.entries)
                  e.key: Set<int>.of(e.value),
              }
            : <int, Set<int>>{
                for (final Territory t in territories)
                  t.id: Set<int>.of(t.neighbors),
              },
        highlightedTargetIds = highlightedTargetIds != null
            ? Set<int>.of(highlightedTargetIds)
            : <int>{},
        consecutiveDesperate = consecutiveDesperate != null
            ? Map<int, int>.of(consecutiveDesperate)
            : <int, int>{
                for (final Player p in players) p.id: 0,
              },
        powerUpsEnabled = powerUpsEnabled ?? config.powerUps;

  factory GameState.initial({
    required List<Territory> territories,
    required List<Player> players,
    Map<int, Set<int>>? adjacency,
    int seed = 1,
    GameConfig config = const GameConfig(),
    bool? powerUpsEnabled,
    AllianceState? allianceState,
  }) {
    return GameState(
      territories: territories,
      players: players,
      adjacency: adjacency,
      currentPlayerIndex: 0,
      turnNumber: 1,
      phase: GamePhase.selectingAttacker,
      seed: seed,
      config: config,
      powerUpsEnabled: powerUpsEnabled,
      allianceState: allianceState,
    );
  }

  final List<Territory> territories;
  final List<Player> players;
  final Map<int, Set<int>> adjacency;
  int currentPlayerIndex;
  int turnNumber;
  GamePhase phase;
  int seed;
  final GameConfig config;
  int? selectedTerritoryId;
  Set<int> highlightedTargetIds;
  BattleResult? lastBattle;
  int? winner;
  Map<int, int> consecutiveDesperate;
  bool powerUpsEnabled;
  AllianceState? allianceState;

  /// Returns the currently active [Player].
  Player get activePlayer => players[currentPlayerIndex];

  static const Object _unset = Object();

  GameState copyWith({
    List<Territory>? territories,
    List<Player>? players,
    Map<int, Set<int>>? adjacency,
    int? currentPlayerIndex,
    int? turnNumber,
    GamePhase? phase,
    int? seed,
    GameConfig? config,
    Object? selectedTerritoryId = _unset,
    Set<int>? highlightedTargetIds,
    Object? lastBattle = _unset,
    Object? winner = _unset,
    Map<int, int>? consecutiveDesperate,
    bool? powerUpsEnabled,
    Object? allianceState = _unset,
  }) {
    return GameState(
      territories: territories ??
          this.territories.map((Territory t) => t.copyWith()).toList(),
      players: players ??
          this.players.map((Player p) => p.copyWith()).toList(),
      adjacency: adjacency ??
          <int, Set<int>>{
            for (final MapEntry<int, Set<int>> e in this.adjacency.entries)
              e.key: Set<int>.of(e.value),
          },
      currentPlayerIndex: currentPlayerIndex ?? this.currentPlayerIndex,
      turnNumber: turnNumber ?? this.turnNumber,
      phase: phase ?? this.phase,
      seed: seed ?? this.seed,
      config: config ?? this.config,
      selectedTerritoryId: identical(selectedTerritoryId, _unset)
          ? this.selectedTerritoryId
          : selectedTerritoryId as int?,
      highlightedTargetIds:
          highlightedTargetIds ?? Set<int>.of(this.highlightedTargetIds),
      lastBattle: identical(lastBattle, _unset)
          ? this.lastBattle
          : lastBattle as BattleResult?,
      winner: identical(winner, _unset) ? this.winner : winner as int?,
      consecutiveDesperate:
          consecutiveDesperate ?? Map<int, int>.of(this.consecutiveDesperate),
      powerUpsEnabled: powerUpsEnabled ?? this.powerUpsEnabled,
      allianceState: identical(allianceState, _unset)
          ? this.allianceState?.copyWith()
          : allianceState as AllianceState?,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is GameState &&
        _listEquals(other.territories, territories) &&
        _listEquals(other.players, players) &&
        other.currentPlayerIndex == currentPlayerIndex &&
        other.turnNumber == turnNumber &&
        other.phase == phase &&
        other.seed == seed &&
        other.config == config &&
        other.selectedTerritoryId == selectedTerritoryId &&
        _setEquals(other.highlightedTargetIds, highlightedTargetIds) &&
        other.lastBattle == lastBattle &&
        other.winner == winner &&
        other.powerUpsEnabled == powerUpsEnabled &&
        other.allianceState == allianceState;
  }

  @override
  int get hashCode => Object.hash(
        Object.hashAll(territories),
        Object.hashAll(players),
        currentPlayerIndex,
        turnNumber,
        phase,
        seed,
        config,
        selectedTerritoryId,
        Object.hashAllUnordered(highlightedTargetIds),
        lastBattle,
        winner,
        powerUpsEnabled,
        allianceState,
      );
}

bool _setEquals<T>(Set<T> a, Set<T> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  return a.containsAll(b);
}

bool _listEquals<T>(List<T> a, List<T> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}
