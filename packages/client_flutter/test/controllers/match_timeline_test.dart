import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/controllers/local_game_controller.dart';
import 'package:client_flutter/controllers/match_timeline.dart';
import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/models/battle_result.dart';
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
  Set<int> neighbors,
) {
  return Territory(
    id: id,
    ownerIndex: ownerIndex,
    diceCount: diceCount,
    cells: <Point>[Point(id.toDouble(), 0)],
    center: Point(id.toDouble(), 0),
    neighbors: neighbors,
  );
}

GameState _createSyntheticState() {
  final List<Territory> territories = <Territory>[
    _makeTerritory(0, 0, 2, <int>{1}),
    _makeTerritory(1, 1, 8, <int>{0, 2}),
    _makeTerritory(2, 1, 3, <int>{1}),
  ];
  final Map<int, Set<int>> adjacency = <int, Set<int>>{
    0: <int>{1},
    1: <int>{0, 2},
    2: <int>{1},
  };
  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'P0', isHuman: true, color: playerColors[0]),
    Player.create(id: 1, name: 'P1', isHuman: false, color: playerColors[1]),
  ];
  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
    seed: 101,
  );
}

Future<LocalGameController> _runSeededAIMatch(int seed) async {
  final LocalGameController ctrl = LocalGameController.fromConfig(
    GameConfig(
      playerCount: 4,
      territoryCount: 20,
      mapSeed: '$seed',
      speed: GameSpeed.instant,
      spectatorMode: true,
      powerUps: true,
      alliances: true,
      aiPersonalities: const <AIPersonalityType?>[
        AIPersonalityType.aggressive,
        AIPersonalityType.balanced,
        AIPersonalityType.expansionist,
        AIPersonalityType.reckless,
      ],
    ),
    seedOverride: seed,
    initialSpeed: GameSpeed.instant,
  );

  ctrl.start();
  for (int i = 0; i < 200 && ctrl.state.phase != GamePhase.gameOver; i++) {
    await Future<void>.delayed(const Duration(milliseconds: 5));
  }
  return ctrl;
}

void main() {
  group('MatchTimeline Recorder (Ticket 03.6)', () {
    test('records initial round snapshot and computes David wins and medals', () {
      final GameState state = _createSyntheticState();
      final MatchTimeline timeline = MatchTimeline(state);

      expect(timeline.territoriesPerRound, <List<int>>[
        <int>[1, 2],
      ]);
      expect(timeline.dicePerRound, <List<int>>[
        <int>[2, 11],
      ]);
      expect(timeline.peakLcc[0], 1);
      expect(timeline.peakLcc[1], 2);

      // Simulate a "David vs. Goliath" win: 2 attacker dice beating 8 defender dice
      state.territories[1].ownerIndex = 0;
      state.territories[1].diceCount = 1;
      state.territories[0].diceCount = 1;
      final BattleEvent davidBattle = BattleEvent(
        result: BattleResult(
          attackerRolls: <int>[6, 6],
          defenderRolls: <int>[1, 1, 1, 1, 1, 1, 1, 1],
          attackerTotal: 12,
          defenderTotal: 8,
          attackerWins: true,
          attackerTerritoryId: 0,
          defenderTerritoryId: 1,
        ),
        attackerId: 0,
        defenderId: 1,
        attackerPlayerIndex: 0,
        defenderPlayerIndex: 1,
        attackerDiceCountBefore: 2,
        defenderDiceCountBefore: 8,
        turnNumber: 1,
      );
      timeline.recordBattle(davidBattle, state);

      // Simulate a successful defense by Player 1
      final BattleEvent defenseBattle = BattleEvent(
        result: BattleResult(
          attackerRolls: <int>[2, 2],
          defenderRolls: <int>[5, 5, 5],
          attackerTotal: 4,
          defenderTotal: 15,
          attackerWins: false,
          attackerTerritoryId: 1,
          defenderTerritoryId: 2,
        ),
        attackerId: 1,
        defenderId: 2,
        attackerPlayerIndex: 0,
        defenderPlayerIndex: 1,
        attackerDiceCountBefore: 2,
        defenderDiceCountBefore: 3,
        turnNumber: 1,
      );
      timeline.recordBattle(defenseBattle, state);

      state.turnNumber = 2;
      timeline.recordTurnEnd(state, roundAdvanced: true);

      expect(timeline.davidWins, hasLength(1));
      expect(timeline.davidWins.first.attackerPlayerId, 0);
      expect(timeline.lowestOddsWin, isNotNull);
      expect(timeline.lowestOddsWin!.isDavidWin, isTrue);
      expect(timeline.mostConquests, (playerId: 0, count: 1));
      expect(timeline.mostDefenses, (playerId: 1, count: 1));
      expect(timeline.biggestSwingRound, isNotNull);
      expect(timeline.biggestSwingRound!.round, 1);
      expect(timeline.biggestSwingRound!.delta.abs(), 1);
      expect(timeline.peakLcc[0], 2);
    });

    test(
      'seeded AI-only match timeline is consistent with final state and deterministic',
      () async {
        final LocalGameController ctrlA = await _runSeededAIMatch(2026);
        final LocalGameController ctrlB = await _runSeededAIMatch(2026);

        expect(ctrlA.state.phase, GamePhase.gameOver);
        expect(ctrlB.state.phase, GamePhase.gameOver);

        final MatchTimeline tA = ctrlA.timeline;
        final MatchTimeline tB = ctrlB.timeline;
        final int winner = ctrlA.state.winner!;

        // Final round snapshot matches final territory counts
        final List<int> finalRoundTerritories = tA.territoriesPerRound.last;
        expect(finalRoundTerritories[winner], ctrlA.state.territories.length);
        for (int p = 0; p < ctrlA.state.players.length; p++) {
          if (p != winner) {
            expect(finalRoundTerritories[p], 0);
          }
        }

        // All 3 defeated players recorded in eliminations
        expect(tA.eliminations, hasLength(3));
        expect(
          tA.eliminations.map(((int, int) e) => e.$1).toSet(),
          isNot(contains(winner)),
        );

        // Determinism across identical seeds
        expect(tA.totalTurns, tB.totalTurns);
        expect(tA.battles.length, tB.battles.length);
        expect(tA.territoriesPerRound, tB.territoriesPerRound);
        expect(tA.dicePerRound, tB.dicePerRound);
        expect(tA.mostConquests, tB.mostConquests);
        expect(tA.mostDefenses, tB.mostDefenses);
        expect(
          tA.lowestOddsWin?.oddsBeforeRoll,
          tB.lowestOddsWin?.oddsBeforeRoll,
        );
        expect(
          tA.biggestSwingRound?.delta,
          tB.biggestSwingRound?.delta,
        );

        ctrlA.dispose();
        ctrlB.dispose();
      },
    );

    test('meets performance (< 1 ms/round) and footprint (<= 200 KB) for 200 rounds', () {
      final GameState state = _createSyntheticState();
      final MatchTimeline timeline = MatchTimeline(state);

      final BattleEvent sampleBattle = BattleEvent(
        result: BattleResult(
          attackerRolls: <int>[4, 5, 6],
          defenderRolls: <int>[2, 3],
          attackerTotal: 15,
          defenderTotal: 5,
          attackerWins: true,
          attackerTerritoryId: 0,
          defenderTerritoryId: 1,
        ),
        attackerId: 0,
        defenderId: 1,
        attackerPlayerIndex: 0,
        defenderPlayerIndex: 1,
        attackerDiceCountBefore: 3,
        defenderDiceCountBefore: 2,
        turnNumber: 1,
      );

      final Stopwatch sw = Stopwatch()..start();
      for (int round = 1; round <= 200; round++) {
        state.turnNumber = round;
        for (int b = 0; b < 5; b++) {
          timeline.recordBattle(sampleBattle, state);
        }
        timeline.recordTurnEnd(state, roundAdvanced: true);
      }
      sw.stop();

      final double msPerRound = sw.elapsedMicroseconds / 1000.0 / 200.0;
      expect(msPerRound, lessThan(1.0));

      // Estimate serialized/in-memory payload size for 200 rounds + 1000 battles
      final int estimatedBytes =
          timeline.territoriesPerRound.length * 6 * 8 +
          timeline.dicePerRound.length * 6 * 8 +
          timeline.battles.length * 64;
      expect(estimatedBytes, lessThanOrEqualTo(200 * 1024));
    });
  });
}
