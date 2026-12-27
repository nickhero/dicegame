import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState() {
  // Simple 4-territory map:
  //  0 -- 1
  //  |    |
  //  2 -- 3
  final Map<int, Set<int>> adjacency = buildAdjacencyMap(
    <(int, int)>[(0, 1), (0, 2), (1, 3), (2, 3)],
  );

  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      center: const Point(0, 0),
      neighbors: <int>{1, 2},
      ownerIndex: 0,
      diceCount: 4,
    ),
    Territory(
      id: 1,
      center: const Point(1, 0),
      neighbors: <int>{0, 3},
      ownerIndex: 1,
      diceCount: 2,
    ),
    Territory(
      id: 2,
      center: const Point(0, 1),
      neighbors: <int>{0, 3},
      ownerIndex: 0,
      diceCount: 3,
    ),
    Territory(
      id: 3,
      center: const Point(1, 1),
      neighbors: <int>{1, 2},
      ownerIndex: 1,
      diceCount: 5,
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'Human', isHuman: true, color: 0x4A90D9),
    Player.create(id: 1, name: 'AI 1', isHuman: false, color: 0xD94A4A),
  ];

  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
  );
}

void main() {
  group('canAttackFrom', () {
    test('returns true when territory has >1 die and enemy neighbor', () {
      final GameState state = _createTestState();
      expect(canAttackFrom(0, state), isTrue);
    });

    test('returns false when territory has 1 die', () {
      final GameState state = _createTestState();
      state.territories[0].dice = 1;
      expect(canAttackFrom(0, state), isFalse);
    });

    test('returns false when all neighbors are friendly', () {
      final GameState state = _createTestState();
      state.territories[1].owner = 0;
      state.territories[2].owner = 0;
      expect(canAttackFrom(2, state), isTrue);
      expect(canAttackFrom(0, state), isFalse);
    });

    test('returns false for enemy territory', () {
      final GameState state = _createTestState();
      expect(canAttackFrom(1, state), isFalse);
    });
  });

  group('canAttack / isValidAttack', () {
    test('validates a legal attack', () {
      final GameState state = _createTestState();
      expect(canAttack(state, 0, 1), isTrue);
      expect(isValidAttack(0, 1, state), isTrue);
    });

    test('rejects attacking own territory', () {
      final GameState state = _createTestState();
      expect(canAttack(state, 0, 2), isFalse);
    });

    test('rejects attacking non-adjacent territory', () {
      final GameState state = _createTestState();
      expect(canAttack(state, 0, 3), isFalse);
    });

    test('rejects attack with 1 die', () {
      final GameState state = _createTestState();
      state.territories[0].dice = 1;
      expect(canAttack(state, 0, 1), isFalse);
    });

    test('rejects attack against allied player', () {
      final GameState state = _createTestState();
      state.allianceState = AllianceState(
        alliances: <AlliancePact>[
          AlliancePact(playerA: 0, playerB: 1, turnsRemaining: 3),
        ],
      );
      expect(canAttack(state, 0, 1), isFalse);
    });
  });

  group('executeAttack', () {
    test('on win: defender taken, dice transferred', () {
      bool foundWin = false;
      for (int seed = 1; seed < 100; seed++) {
        final GameState testState = _createTestState();
        testState.territories[0].dice = 8;
        testState.territories[1].dice = 1;
        final SeededRandom rng = SeededRandom(seed);
        final BattleResult result = executeAttack(
          testState,
          0,
          1,
          random: rng,
        );
        if (result.attackerWins) {
          expect(testState.territories[1].owner, equals(0));
          expect(testState.territories[0].dice, equals(1));
          expect(testState.territories[1].dice, equals(7));
          foundWin = true;
          break;
        }
      }
      expect(foundWin, isTrue);
    });

    test('on loss: attacker dice reduced to 1', () {
      bool foundLoss = false;
      for (int seed = 1; seed < 100; seed++) {
        final GameState testState = _createTestState();
        testState.territories[0].dice = 2;
        testState.territories[1].dice = 8;
        final SeededRandom rng = SeededRandom(seed);
        final BattleResult result = executeAttack(
          testState,
          0,
          1,
          random: rng,
        );
        if (!result.attackerWins) {
          expect(testState.territories[1].owner, equals(1));
          expect(testState.territories[0].dice, equals(1));
          foundLoss = true;
          break;
        }
      }
      expect(foundLoss, isTrue);
    });

    test('detects player elimination and game end', () {
      bool foundWin = false;
      for (int seed = 1; seed < 100; seed++) {
        final GameState testState = _createTestState();
        testState.territories[0].dice = 8;
        testState.territories[1].dice = 1;
        testState.territories[3].owner = 0;
        final SeededRandom rng = SeededRandom(seed);
        final BattleResult result = executeAttack(
          testState,
          0,
          1,
          random: rng,
        );
        if (result.attackerWins) {
          expect(testState.players[1].isAlive, isFalse);
          expect(testState.winner, equals(0));
          expect(testState.phase, equals(GamePhase.gameOver));
          expect(checkGameEnd(testState), equals(0));
          foundWin = true;
          break;
        }
      }
      expect(foundWin, isTrue);
    });
  });

  group('endTurn', () {
    test('distributes LCC reinforcement dice and advances player', () {
      final GameState state = _createTestState();
      final SeededRandom rng = SeededRandom(42);
      final int prevDice0 = state.territories[0].dice;
      final int prevDice2 = state.territories[2].dice;

      endTurn(state, rng);

      expect(state.currentPlayerIndex, equals(1));
      final int newDice0 = state.territories[0].dice;
      final int newDice2 = state.territories[2].dice;
      expect(newDice0 + newDice2, equals(prevDice0 + prevDice2 + 2));
    });

    test('caps territories at 8 dice and stores surplus in reserveDice', () {
      final GameState state = _createTestState();
      state.territories[0].dice = 8;
      state.territories[2].dice = 7;

      endTurn(state, SeededRandom(42));

      // LCC = 2; territory 2 takes 1 die to reach 8, 1 surplus goes to reserve
      expect(state.territories[0].dice, equals(8));
      expect(state.territories[2].dice, equals(8));
      expect(state.players[0].reserveDice, equals(1));
    });

    test('skips eliminated players and increments turnNumber on wrap', () {
      final GameState state = _createTestState();
      state.players[1].isAlive = false;
      state.players.add(
        Player.create(id: 2, name: 'AI 2', isHuman: false, color: 0x4AD94A),
      );
      state.territories[1].owner = 2;

      final SeededRandom rng = SeededRandom(42);
      endTurn(state, rng);
      expect(state.currentPlayerIndex, equals(2));
      expect(state.turnNumber, equals(1));

      endTurn(state, rng);
      expect(state.currentPlayerIndex, equals(0));
      expect(state.turnNumber, equals(2));
    });
  });

  group('getAttackableTerritories & getValidTargets', () {
    test('returns territories that can attack and valid enemy targets', () {
      final GameState state = _createTestState();
      final List<Territory> attackable = getAttackableTerritories(state);
      expect(attackable, isNotEmpty);
      for (final Territory t in attackable) {
        expect(t.owner, equals(0));
        expect(t.dice, greaterThan(1));
      }

      final List<Territory> targets = getValidTargets(0, state);
      expect(targets.length, equals(1));
      expect(targets[0].id, equals(1));
    });
  });
}
