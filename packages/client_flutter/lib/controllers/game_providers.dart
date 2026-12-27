import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:collection/collection.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Holds the current match setup configuration.
final StateProvider<GameConfig> gameConfigProvider =
    StateProvider<GameConfig>((Ref ref) => const GameConfig());

/// Lifecycle-aware notifier managing the active [GameController] instance.
///
/// Automatically disposes the previous controller when replaced or when the
/// provider itself is disposed.
class GameControllerNotifier extends StateNotifier<GameController?> {
  GameControllerNotifier() : super(null);

  /// Replaces the current controller (disposing any previous instance).
  void setController(GameController? controller) {
    if (identical(state, controller)) return;
    final GameController? previous = state;
    state = controller;
    previous?.dispose();
  }

  /// Creates, sets, and optionally starts a new [LocalGameController] from [config].
  LocalGameController startLocalMatch(
    GameConfig config, {
    int? localPlayerIndex,
    int? seedOverride,
    GameSpeed? initialSpeed,
    GameControllerCallbacks callbacks = const GameControllerCallbacks(),
    bool autoStart = true,
  }) {
    final LocalGameController controller = LocalGameController.fromConfig(
      config,
      localPlayerIndex: localPlayerIndex,
      seedOverride: seedOverride,
      initialSpeed: initialSpeed,
      callbacks: callbacks,
    );
    setController(controller);
    if (autoStart) {
      controller.start();
    }
    return controller;
  }

  /// Clears and disposes the active controller.
  void clear() {
    setController(null);
  }

  @override
  void dispose() {
    state?.dispose();
    super.dispose();
  }
}

/// StateNotifierProvider for managing the active [GameController] lifecycle.
final StateNotifierProvider<GameControllerNotifier, GameController?>
    activeGameControllerProvider =
    StateNotifierProvider<GameControllerNotifier, GameController?>(
  (Ref ref) => GameControllerNotifier(),
);

/// Exposes the active [GameController] instance (can be overridden in tests/screens).
final Provider<GameController?> gameControllerProvider =
    Provider<GameController?>((Ref ref) {
  return ref.watch(activeGameControllerProvider);
});

/// Emits [GameState] updates from the active [GameController]'s [ValueListenable].
final Provider<GameState?> gameStateProvider = Provider<GameState?>((Ref ref) {
  final GameController? controller = ref.watch(gameControllerProvider);
  if (controller == null) return null;

  void onStateChanged() {
    ref.invalidateSelf();
  }

  controller.stateListenable.addListener(onStateChanged);
  ref.onDispose(() {
    controller.stateListenable.removeListener(onStateChanged);
  });

  return controller.stateListenable.value;
});

/// Currently focused/selected territory ID (`null` when no territory is selected).
///
/// Rebuilds dependents only when `selectedTerritoryId` changes.
final Provider<int?> selectedTerritoryProvider = Provider<int?>((Ref ref) {
  return ref.watch(
    gameStateProvider.select((GameState? s) => s?.selectedTerritoryId),
  );
});

/// Set of valid target territory IDs for the currently selected territory.
///
/// Uses [SetEquality] so dependents only rebuild when the set of target IDs
/// actually changes.
final Provider<Set<int>> attackableTerritoriesProvider =
    Provider<Set<int>>((Ref ref) {
  Set<int> previous = const <int>{};
  ref.listen<GameState?>(
    gameStateProvider,
    (GameState? prev, GameState? next) {
      final Set<int> nextTargets = next?.highlightedTargetIds ?? const <int>{};
      if (!const SetEquality<int>().equals(previous, nextTargets)) {
        previous = Set<int>.unmodifiable(nextTargets);
        ref.invalidateSelf();
      }
    },
  );
  final Set<int> current =
      ref.read(gameStateProvider)?.highlightedTargetIds ?? const <int>{};
  previous = Set<int>.unmodifiable(current);
  return previous;
});

/// Currently active turn [Player] object.
///
/// Rebuilds dependents only when the active [Player] value changes.
final Provider<Player?> activePlayerProvider = Provider<Player?>((Ref ref) {
  return ref.watch(
    gameStateProvider.select((GameState? s) => s?.activePlayer),
  );
});

/// Notifier synchronizing the user-selected [GameSpeed] with the active [GameController].
class GameSpeedNotifier extends StateNotifier<GameSpeed> {
  GameSpeedNotifier(this._controller)
      : super(_controller?.gameSpeed ?? GameSpeed.normal);

  final GameController? _controller;

  /// Updates the game speed and forwards it to the active [GameController].
  void setSpeed(GameSpeed speed) {
    if (state == speed) return;
    state = speed;
    _controller?.setGameSpeed(speed);
  }
}

/// User-selected [GameSpeed] (`normal`, `fast`, `instant`).
final StateNotifierProvider<GameSpeedNotifier, GameSpeed> gameSpeedProvider =
    StateNotifierProvider<GameSpeedNotifier, GameSpeed>((Ref ref) {
  final GameController? controller = ref.watch(gameControllerProvider);
  return GameSpeedNotifier(controller);
});

/// Whether an undo action is currently available for the active human turn.
final Provider<bool> canUndoProvider = Provider<bool>((Ref ref) {
  final GameController? controller = ref.watch(gameControllerProvider);
  ref.watch(gameStateProvider);
  return controller?.canUndo() ?? false;
});

/// Exposes the [MatchTimeline] telemetry recorder for the active match.
final Provider<MatchTimeline?> matchTimelineProvider =
    Provider<MatchTimeline?>((Ref ref) {
  final GameController? controller = ref.watch(gameControllerProvider);
  ref.watch(gameStateProvider.select((GameState? s) => s?.turnNumber));
  if (controller is LocalGameController) {
    return controller.timeline;
  }
  return null;
});
