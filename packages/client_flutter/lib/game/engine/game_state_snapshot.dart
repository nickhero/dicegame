import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/alliance_models.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';

typedef StateSnapshot = GameStateSnapshot;

/// Immutable snapshot of a single territory's mutable state.
class TerritorySnapshot {
  const TerritorySnapshot({
    required this.owner,
    required this.dice,
    this.powerUp,
  });

  final int owner;
  final int dice;
  final PowerUpType? powerUp;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is TerritorySnapshot &&
        other.owner == owner &&
        other.dice == dice &&
        other.powerUp == powerUp;
  }

  @override
  int get hashCode => Object.hash(owner, dice, powerUp);
}

/// Immutable snapshot of a single player's mutable state.
class PlayerSnapshot {
  const PlayerSnapshot({
    required this.id,
    required this.isAlive,
    required this.territories,
    required this.reserveDice,
  });

  final int id;
  final bool isAlive;
  final int territories;
  final int reserveDice;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is PlayerSnapshot &&
        other.id == id &&
        other.isAlive == isAlive &&
        other.territories == territories &&
        other.reserveDice == reserveDice;
  }

  @override
  int get hashCode => Object.hash(id, isAlive, territories, reserveDice);
}

/// Deep-cloned snapshot of a [GameState] for undo/redo operations.
class GameStateSnapshot {
  GameStateSnapshot({
    required List<TerritorySnapshot> territories,
    required List<PlayerSnapshot> players,
    required this.currentPlayerIndex,
    required this.turnNumber,
    required this.selectedTerritoryId,
    required Set<int> highlightedTargetIds,
    required List<(int, int)> consecutiveDesperate,
    required this.powerUpsEnabled,
    required this.seed,
    this.rngState,
    this.allianceState,
  })  : territories = List<TerritorySnapshot>.unmodifiable(territories),
        players = List<PlayerSnapshot>.unmodifiable(players),
        highlightedTargetIds = Set<int>.unmodifiable(highlightedTargetIds),
        consecutiveDesperate =
            List<(int, int)>.unmodifiable(consecutiveDesperate);

  factory GameStateSnapshot.fromState(GameState state, [SeededRandom? rng]) =>
      createSnapshot(state, rng);

  final List<TerritorySnapshot> territories;
  final List<PlayerSnapshot> players;
  final int currentPlayerIndex;
  final int turnNumber;
  final int? selectedTerritoryId;
  final Set<int> highlightedTargetIds;
  final List<(int, int)> consecutiveDesperate;
  final bool powerUpsEnabled;
  final int seed;
  final int? rngState;
  final AllianceState? allianceState;

  /// Restores [state] (and optional [rng]) in place to match this snapshot.
  void restore(GameState state, [SeededRandom? rng]) =>
      restoreSnapshot(state, this, rng);
}

/// Creates a deep-cloned [GameStateSnapshot] from [state].
///
/// Mirrors `createSnapshot` in `packages/shared/src/game/GameStateSnapshot.ts`.
GameStateSnapshot createSnapshot(GameState state, [SeededRandom? rng]) {
  return GameStateSnapshot(
    territories: <TerritorySnapshot>[
      for (final Territory t in state.territories)
        TerritorySnapshot(
          owner: t.ownerIndex,
          dice: t.diceCount,
          powerUp: t.powerUp,
        ),
    ],
    players: <PlayerSnapshot>[
      for (final Player p in state.players)
        PlayerSnapshot(
          id: p.id,
          isAlive: p.isAlive,
          territories: state.territories
              .where((Territory t) => t.ownerIndex == p.id)
              .length,
          reserveDice: p.reserveDice,
        ),
    ],
    currentPlayerIndex: state.currentPlayerIndex,
    turnNumber: state.turnNumber,
    selectedTerritoryId: state.selectedTerritoryId,
    highlightedTargetIds: Set<int>.of(state.highlightedTargetIds),
    consecutiveDesperate: <(int, int)>[
      for (final MapEntry<int, int> e in state.consecutiveDesperate.entries)
        (e.key, e.value),
    ],
    powerUpsEnabled: state.powerUpsEnabled,
    seed: state.seed,
    rngState: rng?.state,
    allianceState: state.allianceState?.copyWith(),
  );
}

/// Restores [state] (and optional [rng]) in place from [snapshot].
///
/// Mirrors `restoreSnapshot` in `packages/shared/src/game/GameStateSnapshot.ts`.
void restoreSnapshot(
  GameState state,
  GameStateSnapshot snapshot, [
  SeededRandom? rng,
]) {
  for (int i = 0; i < snapshot.territories.length; i++) {
    final TerritorySnapshot src = snapshot.territories[i];
    final Territory dest = state.territories[i];
    dest.ownerIndex = src.owner;
    dest.diceCount = src.dice;
    dest.powerUp = src.powerUp;
  }

  for (final PlayerSnapshot pSnap in snapshot.players) {
    for (final Player player in state.players) {
      if (player.id == pSnap.id) {
        player.isAlive = pSnap.isAlive;
        player.reserveDice = pSnap.reserveDice;
        break;
      }
    }
  }

  state.currentPlayerIndex = snapshot.currentPlayerIndex;
  state.turnNumber = snapshot.turnNumber;
  state.selectedTerritoryId = snapshot.selectedTerritoryId;
  state.highlightedTargetIds = Set<int>.of(snapshot.highlightedTargetIds);
  state.seed = snapshot.seed;

  if (rng != null && snapshot.rngState != null) {
    rng.state = snapshot.rngState!;
  }

  state.consecutiveDesperate.clear();
  for (final (int key, int value) in snapshot.consecutiveDesperate) {
    state.consecutiveDesperate[key] = value;
  }

  state.powerUpsEnabled = snapshot.powerUpsEnabled;

  if (snapshot.allianceState != null) {
    state.allianceState = snapshot.allianceState!.copyWith();
  } else {
    state.allianceState = null;
  }
}

/// Manages a stack of [GameStateSnapshot] instances for multi-step undo during a human turn.
class SnapshotStack {
  final List<GameStateSnapshot> _stack = <GameStateSnapshot>[];

  bool get canUndo => _stack.isNotEmpty;
  int get length => _stack.length;

  /// Captures and pushes a snapshot of [state] onto the undo stack.
  GameStateSnapshot push(GameState state, [SeededRandom? rng]) {
    final GameStateSnapshot snap = createSnapshot(state, rng);
    _stack.add(snap);
    return snap;
  }

  /// Pops the most recent snapshot and restores [state] to it.
  /// Returns `true` if a snapshot was restored, or `false` if the stack was empty.
  bool restore(GameState state, [SeededRandom? rng]) {
    if (_stack.isEmpty) return false;
    final GameStateSnapshot snap = _stack.removeLast();
    restoreSnapshot(state, snap, rng);
    return true;
  }

  /// Clears all stored snapshots (e.g. when the human turn ends).
  void clear() {
    _stack.clear();
  }
}
