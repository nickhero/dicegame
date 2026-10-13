import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/controllers/local_ai_turn_runner.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:flutter_test/flutter_test.dart';

Territory _makeTerritory(
  int id,
  int ownerIndex,
  int diceCount,
  List<int> neighbors, {
  PowerUpType? powerUp,
}) {
  return Territory(
    id: id,
    ownerIndex: ownerIndex,
    diceCount: diceCount,
    cells: <Point>[Point(id.toDouble(), 0)],
    center: Point(id.toDouble(), 0),
    neighbors: neighbors.toSet(),
    powerUp: powerUp,
  );
}

GameState _createSyntheticAITurnState({
  int aiDice = 8,
  int enemyDice = 1,
  bool powerUpsEnabled = false,
  bool alliancesEnabled = false,
  int turnNumber = 1,
}) {
  final List<Territory> territories = <Territory>[
    _makeTerritory(0, 0, 3, <int>[1]),
    _makeTerritory(1, 1, aiDice, <int>[0, 2]),
    _makeTerritory(2, 0, enemyDice, <int>[1]),
  ];
  final Map<int, Set<int>> adjacency = <int, Set<int>>{
    0: <int>{1},
    1: <int>{0, 2},
    2: <int>{1},
  };
  final List<Player> players = <Player>[
    Player.create(
      id: 0,
      name: 'Human',
      isHuman: true,
      color: playerColors[0],
    ),
    Player.create(
      id: 1,
      name: 'AI',
      isHuman: false,
      color: playerColors[1],
      personality: AIPersonalityType.aggressive,
    ),
  ];
  final GameConfig config = GameConfig(
    playerCount: 2,
    territoryCount: 3,
    powerUps: powerUpsEnabled,
    alliances: alliancesEnabled,
    mapSeed: '42',
  );
  final GameState state = GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
    seed: 42,
    config: config,
    powerUpsEnabled: powerUpsEnabled,
    allianceState: alliancesEnabled ? createAllianceState(2) : null,
  );
  state.currentPlayerIndex = 1; // AI player's turn
  state.turnNumber = turnNumber;
  return state;
}

void main() {
  group('LocalAITurnRunner (Ticket 03.3)', () {
    test('delayForSpeed maps GameSpeed values accurately', () {
      expect(
        LocalAITurnRunner.delayForSpeed(GameSpeed.normal),
        const Duration(milliseconds: 600),
      );
      expect(
        LocalAITurnRunner.delayForSpeed(GameSpeed.fast),
        const Duration(milliseconds: 200),
      );
      expect(
        LocalAITurnRunner.delayForSpeed(GameSpeed.instant),
        Duration.zero,
      );
    });

    test('does nothing if currentPlayer is human', () async {
      final GameState state = _createSyntheticAITurnState();
      state.currentPlayerIndex = 0; // Human turn
      int battleCount = 0;
      int turnChangedCount = 0;

      final LocalGameController ctrl = LocalGameController(
        initialState: state,
        initialSpeed: GameSpeed.instant,
        callbacks: GameControllerCallbacks(
          onBattleResult: (_) => battleCount++,
          onTurnChanged: (_) => turnChangedCount++,
        ),
      );

      await ctrl.aiRunner.runTurn();
      expect(battleCount, 0);
      expect(turnChangedCount, 0);
      expect(ctrl.state.currentPlayerIndex, 0);
      ctrl.dispose();
    });

    test(
      'steps through profitable AI moves on instant speed and calls endTurn',
      () async {
        final GameState state = _createSyntheticAITurnState(
          aiDice: 8,
          enemyDice: 1,
        );
        final List<BattleEvent> battles = <BattleEvent>[];
        final List<TurnChangedEvent> turns = <TurnChangedEvent>[];
        final List<AIActionEvent> aiActions = <AIActionEvent>[];

        final LocalGameController ctrl = LocalGameController(
          initialState: state,
          rng: SeededRandom(42),
          initialSpeed: GameSpeed.instant,
          callbacks: GameControllerCallbacks(
            onBattleResult: battles.add,
            onTurnChanged: turns.add,
            onAIAction: aiActions.add,
          ),
        );

        await ctrl.aiRunner.runTurn();

        expect(battles, isNotEmpty);
        expect(aiActions, isNotEmpty);
        expect(aiActions.first.actionType, 'attack');
        // After AI finishes its attacks, it calls endTurn() and advances to player 0
        expect(turns.length, 1);
        expect(turns.first.previousPlayerIndex, 1);
        expect(ctrl.state.currentPlayerIndex, 0);
        expect(ctrl.aiRunner.isRunning, isFalse);
        ctrl.dispose();
      },
    );

    test('respects fast speed pacing (200ms per move)', () async {
      final GameState state = _createSyntheticAITurnState(
        aiDice: 8,
        enemyDice: 1,
      );
      final LocalGameController ctrl = LocalGameController(
        initialState: state,
        rng: SeededRandom(42),
        initialSpeed: GameSpeed.fast,
      );

      final Stopwatch sw = Stopwatch()..start();
      await ctrl.aiRunner.runTurn();
      sw.stop();

      // At least 1 attack took place with a ~200ms pause
      expect(sw.elapsedMilliseconds, greaterThanOrEqualTo(170));
      expect(ctrl.state.currentPlayerIndex, 0);
      ctrl.dispose();
    });

    test('abort() immediately cancels an in-flight delayed AI turn', () async {
      final GameState state = _createSyntheticAITurnState(
        aiDice: 8,
        enemyDice: 1,
      );
      int turnChanges = 0;

      final LocalGameController ctrl = LocalGameController(
        initialState: state,
        rng: SeededRandom(42),
        initialSpeed: GameSpeed.normal, // 600ms delay
        callbacks: GameControllerCallbacks(
          onTurnChanged: (_) => turnChanges++,
        ),
      );

      final Stopwatch sw = Stopwatch()..start();
      final Future<void> runFuture = ctrl.aiRunner.runTurn();
      expect(ctrl.aiRunner.isRunning, isTrue);

      // Abort after 30ms — should cancel the 600ms timer immediately
      await Future<void>.delayed(const Duration(milliseconds: 30));
      ctrl.aiRunner.abort();
      await runFuture;
      sw.stop();

      expect(ctrl.aiRunner.isAborted, isTrue);
      expect(ctrl.aiRunner.isRunning, isFalse);
      expect(turnChanges, 0);
      expect(sw.elapsedMilliseconds, lessThan(300));
      ctrl.dispose();
    });

    test('pause() and resume() gate AI execution cleanly', () async {
      final GameState state = _createSyntheticAITurnState(
        aiDice: 8,
        enemyDice: 1,
      );
      int turnChanges = 0;

      final LocalGameController ctrl = LocalGameController(
        initialState: state,
        rng: SeededRandom(42),
        initialSpeed: GameSpeed.instant,
        callbacks: GameControllerCallbacks(
          onTurnChanged: (_) => turnChanges++,
        ),
      );

      ctrl.pause();
      expect(ctrl.aiRunner.isPaused, isTrue);

      final Future<void> runFuture = ctrl.aiRunner.runTurn();
      await Future<void>.delayed(const Duration(milliseconds: 20));
      // Still paused — turn has not completed yet
      expect(turnChanges, 0);

      ctrl.resume();
      await runFuture;
      expect(turnChanges, 1);
      expect(ctrl.state.currentPlayerIndex, 0);
      ctrl.dispose();
    });

    test('uses manual territory power-ups (reinforce and fortify) before attacking', () async {
      final List<Territory> territories = <Territory>[
        _makeTerritory(0, 0, 8, <int>[1]),
        _makeTerritory(
          1,
          1,
          4,
          <int>[0, 2],
          powerUp: PowerUpType.reinforce,
        ),
        _makeTerritory(
          2,
          1,
          4,
          <int>[1],
          powerUp: PowerUpType.fortify,
        ),
      ];
      final Map<int, Set<int>> adjacency = <int, Set<int>>{
        0: <int>{1},
        1: <int>{0, 2},
        2: <int>{1},
      };
      final List<Player> players = <Player>[
        Player.create(
          id: 0,
          name: 'Human',
          isHuman: true,
          color: playerColors[0],
        ),
        Player.create(
          id: 1,
          name: 'AI',
          isHuman: false,
          color: playerColors[1],
          personality: AIPersonalityType.cautious,
        ),
      ];
      final GameState state = GameState.initial(
        territories: territories,
        players: players,
        adjacency: adjacency,
        seed: 42,
        config: const GameConfig(
          playerCount: 2,
          territoryCount: 3,
          powerUps: true,
        ),
        powerUpsEnabled: true,
      );
      state.currentPlayerIndex = 1;

      final List<String> logs = <String>[];
      final LocalGameController ctrl = LocalGameController(
        initialState: state,
        rng: SeededRandom(42),
        initialSpeed: GameSpeed.instant,
        callbacks: GameControllerCallbacks(
          onEventLog: (String msg, int _) => logs.add(msg),
        ),
      );

      await ctrl.aiRunner.runTurn();

      expect(
        logs.any((String l) => l.contains('reinforce')),
        isTrue,
      );
      expect(
        logs.any((String l) => l.contains('fortify')),
        isTrue,
      );
      ctrl.dispose();
    });
  });
}
