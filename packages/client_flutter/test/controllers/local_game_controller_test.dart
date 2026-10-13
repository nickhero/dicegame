import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/controllers/game_providers.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _TestHarness {
  _TestHarness({
    bool undoEnabled = true,
    GameSpeed speed = GameSpeed.normal,
    int seed = 12345,
    int playerCount = 2,
  }) {
    rng = SeededRandom(seed);
    final GeneratedMap map = generateMap(
      25,
      rng,
      gridType: GridType.square,
      shape: MapShape.rectangle,
    );
    assignTerritories(map.territories, playerCount, rng);

    final List<Player> players = <Player>[
      Player.create(
        id: 0,
        name: 'Human',
        isHuman: true,
        color: playerColors[0],
      ),
      for (int i = 1; i < playerCount; i++)
        Player.create(
          id: i,
          name: 'AI $i',
          isHuman: false,
          color: playerColors[i % playerColors.length],
          personality: AIPersonalityType.balanced,
        ),
    ];

    final GameState initialState = GameState.initial(
      territories: map.territories,
      players: players,
      adjacency: map.adjacency,
      seed: seed,
      config: GameConfig(
        playerCount: playerCount,
        territoryCount: map.territories.length,
        undoEnabled: undoEnabled,
        speed: speed,
        alliances: true,
      ),
      allianceState: createAllianceState(playerCount),
    );

    controller = LocalGameController(
      initialState: initialState,
      localPlayerIndex: 0,
      rng: rng,
      undoEnabled: undoEnabled,
      initialSpeed: speed,
      callbacks: GameControllerCallbacks(
        onStateUpdate: (GameState s, {bool animated = false}) {
          stateUpdates.add(s);
        },
        onBattleResult: (BattleEvent b) {
          battleEvents.add(b);
        },
        onTurnChanged: (TurnChangedEvent t) {
          turnChangedEvents.add(t);
        },
        onGameOver: (int? winner, {Map<String, Object?>? stats}) {
          gameOverWinners.add(winner);
        },
        onEventLog: (String message, int color) {
          eventLogs.add((message, color));
        },
        onAllianceProposal: (AllianceProposal proposal) {
          allianceProposals.add(proposal);
        },
        onAIAction: (AIActionEvent action) {
          aiActions.add(action);
        },
        onToast: (String message, ToastType type) {
          toasts.add((message, type));
        },
      ),
    );
  }

  late final SeededRandom rng;
  late final LocalGameController controller;

  final List<GameState> stateUpdates = <GameState>[];
  final List<BattleEvent> battleEvents = <BattleEvent>[];
  final List<TurnChangedEvent> turnChangedEvents = <TurnChangedEvent>[];
  final List<int?> gameOverWinners = <int?>[];
  final List<(String, int)> eventLogs = <(String, int)>[];
  final List<AllianceProposal> allianceProposals = <AllianceProposal>[];
  final List<AIActionEvent> aiActions = <AIActionEvent>[];
  final List<(String, ToastType)> toasts = <(String, ToastType)>[];

  void dispose() => controller.dispose();
}

(int, int)? _findValidAttackPair(GameState state, int playerIndex) {
  for (final Territory t in state.territories) {
    if (t.ownerIndex == playerIndex && t.diceCount > 1) {
      for (final int nId in t.neighbors) {
        if (state.territories[nId].ownerIndex != playerIndex) {
          return (t.id, nId);
        }
      }
    }
  }
  return null;
}

void main() {
  group('LocalGameController Parity & Flow Tests (Ticket 03.5)', () {
    test('initializes correctly with local state', () {
      final _TestHarness h = _TestHarness();
      final LocalGameController ctrl = h.controller;

      expect(ctrl.isOnline, isFalse);
      expect(ctrl.getLocalPlayerIndex(), 0);
      expect(ctrl.getState().territories, isNotEmpty);
      expect(ctrl.canUndo(), isFalse);
      h.dispose();
    });

    test(
      'performs valid attack and emits battle result, stream event, and state update',
      () async {
        final _TestHarness h = _TestHarness();
        final LocalGameController ctrl = h.controller;
        final GameState state = ctrl.getState();

        final List<BattleResult> streamedResults = <BattleResult>[];
        final sub = ctrl.battleStream.listen(streamedResults.add);

        final (int, int)? pair = _findValidAttackPair(state, 0);
        expect(pair, isNotNull);

        final bool attacked = await ctrl.attack(pair!.$1, pair.$2);
        expect(attacked, isTrue);
        expect(h.battleEvents, hasLength(1));
        expect(h.stateUpdates, isNotEmpty);
        expect(ctrl.canUndo(), isTrue);

        await Future<void>.delayed(Duration.zero);
        expect(streamedResults, hasLength(1));

        await sub.cancel();
        h.dispose();
      },
    );

    test('supports undo after attack and restores dice counts', () async {
      final _TestHarness h = _TestHarness();
      final LocalGameController ctrl = h.controller;
      final GameState state = ctrl.getState();

      final Territory t0 = state.territories[0];
      final int nId = t0.neighbors.first;
      t0.ownerIndex = 0;
      t0.diceCount = 8;
      state.territories[nId].ownerIndex = 1;
      state.territories[nId].diceCount = 1;

      final bool attacked = await ctrl.attack(t0.id, nId);
      expect(attacked, isTrue);
      expect(ctrl.canUndo(), isTrue);
      expect(ctrl.state.territories[t0.id].diceCount, 1);

      final bool undone = await ctrl.undo();
      expect(undone, isTrue);
      expect(ctrl.canUndo(), isFalse);
      expect(ctrl.state.territories[t0.id].ownerIndex, 0);
      expect(ctrl.state.territories[t0.id].diceCount, 8);
      expect(ctrl.state.territories[nId].ownerIndex, 1);
      expect(ctrl.state.territories[nId].diceCount, 1);
      expect(
        h.eventLogs.any(((String, int) e) => e.$1.contains('Attack undone')),
        isTrue,
      );
      h.dispose();
    });

    group('Human input validation scenarios', () {
      test('rejects attacking non-neighbor or self', () async {
        final _TestHarness h = _TestHarness();
        final LocalGameController ctrl = h.controller;
        final GameState state = ctrl.getState();

        final Territory t0 = state.territories[0];
        t0.ownerIndex = 0;
        t0.diceCount = 5;

        // Attacking self
        expect(await ctrl.attack(t0.id, t0.id), isFalse);

        // Attacking owned neighbor
        final int ownedNeighbor = t0.neighbors.first;
        state.territories[ownedNeighbor].ownerIndex = 0;
        expect(await ctrl.attack(t0.id, ownedNeighbor), isFalse);

        // Attacking non-neighbor enemy
        final Territory nonNeighborEnemy = state.territories.firstWhere(
          (Territory t) => t.id != t0.id && !t0.neighbors.contains(t.id),
        );
        nonNeighborEnemy.ownerIndex = 1;
        expect(await ctrl.attack(t0.id, nonNeighborEnemy.id), isFalse);

        expect(h.battleEvents, isEmpty);
        h.dispose();
      });

      test('rejects attacking with 1 die', () async {
        final _TestHarness h = _TestHarness();
        final LocalGameController ctrl = h.controller;
        final GameState state = ctrl.getState();

        final Territory t0 = state.territories[0];
        final int nId = t0.neighbors.first;
        t0.ownerIndex = 0;
        t0.diceCount = 1;
        state.territories[nId].ownerIndex = 1;
        state.territories[nId].diceCount = 1;

        expect(await ctrl.attack(t0.id, nId), isFalse);
        expect(h.battleEvents, isEmpty);
        h.dispose();
      });

      test('rejects attacking allied territory', () async {
        final _TestHarness h = _TestHarness();
        final LocalGameController ctrl = h.controller;
        final GameState state = ctrl.getState();

        formAlliance(state.allianceState!, 0, 1, state.turnNumber);

        final Territory t0 = state.territories[0];
        final int nId = t0.neighbors.first;
        t0.ownerIndex = 0;
        t0.diceCount = 6;
        state.territories[nId].ownerIndex = 1;
        state.territories[nId].diceCount = 1;

        expect(await ctrl.attack(t0.id, nId), isFalse);
        expect(h.battleEvents, isEmpty);
        h.dispose();
      });

      test('rejects manual attacks during AI turn', () async {
        final _TestHarness h = _TestHarness();
        final LocalGameController ctrl = h.controller;
        final GameState state = ctrl.getState();

        state.currentPlayerIndex = 1; // AI player
        final (int, int)? aiPair = _findValidAttackPair(state, 1);
        if (aiPair != null) {
          expect(await ctrl.attack(aiPair.$1, aiPair.$2), isFalse);
        }
        h.dispose();
      });

      test(
        'selectTerritory selects attacker, highlights targets, and attacks on target tap',
        () async {
          final _TestHarness h = _TestHarness();
          final LocalGameController ctrl = h.controller;
          final GameState state = ctrl.getState();

          final Territory t0 = state.territories[0];
          final int nId = t0.neighbors.first;
          t0.ownerIndex = 0;
          t0.diceCount = 6;
          state.territories[nId].ownerIndex = 1;
          state.territories[nId].diceCount = 1;

          ctrl.selectTerritory(t0.id);
          expect(ctrl.state.selectedTerritoryId, t0.id);
          expect(ctrl.state.highlightedTargetIds, contains(nId));

          // Tapping the same territory deselects it
          ctrl.selectTerritory(t0.id);
          expect(ctrl.state.selectedTerritoryId, isNull);
          expect(ctrl.state.highlightedTargetIds, isEmpty);

          // Select again and tap the highlighted enemy target to trigger attack
          ctrl.selectTerritory(t0.id);
          ctrl.selectTerritory(nId);
          await Future<void>.delayed(Duration.zero);

          expect(h.battleEvents, hasLength(1));
          expect(h.battleEvents.first.attackerId, t0.id);
          expect(h.battleEvents.first.defenderId, nId);
          h.dispose();
        },
      );
    });

    test('handles endTurn and records bonus dice with TurnChangedEvent', () async {
      final _TestHarness h = _TestHarness(speed: GameSpeed.instant);
      final LocalGameController ctrl = h.controller;

      await ctrl.endTurn();

      expect(h.turnChangedEvents, isNotEmpty);
      final TurnChangedEvent firstTurn = h.turnChangedEvents.first;
      expect(firstTurn.previousPlayerIndex, 0);
      expect(firstTurn.bonusDice, greaterThan(0));
      expect(firstTurn.distribution, isNotNull);
      expect(firstTurn.distribution!.totalBonus, firstTurn.bonusDice);
      expect(h.stateUpdates, isNotEmpty);
      h.dispose();
    });

    test(
      'executes AI turns automatically on instant speed after human endTurn',
      () async {
        final _TestHarness h = _TestHarness(speed: GameSpeed.instant);
        final LocalGameController ctrl = h.controller;

        await ctrl.endTurn();
        await Future<void>.delayed(const Duration(milliseconds: 50));

        // Human endTurn -> AI turn -> AI endTurn -> back to human
        expect(h.turnChangedEvents.length, greaterThanOrEqualTo(2));
        expect(ctrl.state.currentPlayerIndex, 0);
        h.dispose();
      },
    );

    test('supports pause, resume, and speed settings', () {
      final _TestHarness h = _TestHarness(speed: GameSpeed.normal);
      final LocalGameController ctrl = h.controller;

      ctrl.setSpeed(GameSpeed.fast);
      expect(ctrl.gameSpeed, GameSpeed.fast);
      ctrl.pause();
      ctrl.resume();
      expect(ctrl.isAITurnRunning(), isFalse);
      h.dispose();
    });

    test('supports local human alliance proposals and acceptance', () async {
      final _TestHarness h = _TestHarness();
      final LocalGameController ctrl = h.controller;
      final GameState state = ctrl.getState();
      state.players[1].isHuman = true; // Two human players

      final bool success = await ctrl.proposeAlliance(1);
      expect(success, isTrue);
      expect(h.allianceProposals, hasLength(1));
      expect(h.allianceProposals.first.fromPlayer, 0);
      expect(h.allianceProposals.first.toPlayer, 1);
      expect(h.allianceProposals.first.duration, 5);

      await ctrl.respondAlliance('0-1-1', true);
      expect(ctrl.state.allianceState!.alliances, hasLength(1));
      expect(h.stateUpdates, isNotEmpty);

      // Trying to propose again when already allied
      final bool secondTry = await ctrl.proposeAlliance(1);
      expect(secondTry, isFalse);
      expect(
        h.toasts.any(
          ((String, ToastType) t) => t.$1.contains('Already allied'),
        ),
        isTrue,
      );
      h.dispose();
    });

    test('supports surrender and concludes match when 1 player remains', () async {
      final _TestHarness h = _TestHarness();
      final LocalGameController ctrl = h.controller;

      await ctrl.surrender();

      expect(ctrl.state.phase, GamePhase.gameOver);
      expect(ctrl.state.winner, 1);
      expect(h.gameOverWinners, <int?>[1]);
      h.dispose();
    });

    test('Riverpod providers expose granular slices and dispose cleanly', () async {
      final ProviderContainer container = ProviderContainer();
      addTearDown(container.dispose);

      final LocalGameController ctrl = container
          .read(activeGameControllerProvider.notifier)
          .startLocalMatch(
            const GameConfig(
              playerCount: 2,
              territoryCount: 18,
              mapSeed: '777',
              speed: GameSpeed.instant,
            ),
            autoStart: false,
          );

      expect(container.read(gameControllerProvider), same(ctrl));
      expect(container.read(gameStateProvider), isNotNull);
      expect(container.read(selectedTerritoryProvider), isNull);
      expect(container.read(attackableTerritoriesProvider), isEmpty);
      expect(container.read(activePlayerProvider)?.id, 0);

      int selectedRebuilds = 0;
      int targetsRebuilds = 0;
      container.listen<int?>(
        selectedTerritoryProvider,
        (_, __) => selectedRebuilds++,
      );
      container.listen<Set<int>>(
        attackableTerritoriesProvider,
        (_, __) => targetsRebuilds++,
      );

      final GameState state = ctrl.state;
      final (int, int)? pair = _findValidAttackPair(state, 0);
      expect(pair, isNotNull);

      ctrl.selectTerritory(pair!.$1);
      expect(container.read(selectedTerritoryProvider), pair.$1);
      expect(container.read(attackableTerritoriesProvider), isNotEmpty);
      expect(selectedRebuilds, 1);
      expect(targetsRebuilds, 1);

      container.read(gameSpeedProvider.notifier).setSpeed(GameSpeed.fast);
      expect(container.read(gameSpeedProvider), GameSpeed.fast);
      expect(ctrl.gameSpeed, GameSpeed.fast);
    });

    test('runs automated AI-only game to completion via LocalGameController', () async {
      int? reportedWinner;
      final LocalGameController ctrl = LocalGameController.fromConfig(
        const GameConfig(
          playerCount: 3,
          territoryCount: 18,
          mapSeed: '999',
          speed: GameSpeed.instant,
          spectatorMode: true,
          powerUps: true,
          alliances: true,
          aiPersonalities: <AIPersonalityType?>[
            AIPersonalityType.aggressive,
            AIPersonalityType.expansionist,
            AIPersonalityType.reckless,
          ],
        ),
        seedOverride: 999,
        initialSpeed: GameSpeed.instant,
        callbacks: GameControllerCallbacks(
          onGameOver: (int? winner, {Map<String, Object?>? stats}) {
            reportedWinner = winner;
          },
        ),
      );

      ctrl.start();

      // Wait for async instant AI loop to complete
      for (int i = 0; i < 100 && ctrl.state.phase != GamePhase.gameOver; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 5));
      }

      expect(ctrl.state.phase, GamePhase.gameOver);
      expect(ctrl.state.winner, isNotNull);
      expect(reportedWinner, ctrl.state.winner);
      expect(ctrl.timeline.totalTurns, greaterThan(0));
      expect(ctrl.timeline.battles, isNotEmpty);
      ctrl.dispose();
    });
  });
}
