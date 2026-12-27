import 'package:client_flutter/game/engine/ai_personality.dart';
import 'package:client_flutter/game/engine/ai_player.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createAITestState() {
  final Map<int, Set<int>> adjacency = buildAdjacencyMap(const <(int, int)>[
    (0, 1),
    (0, 2),
    (1, 3),
    (2, 3),
  ]);

  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 5,
      cells: const <Point>[],
      center: const Point(0, 0),
      neighbors: <int>{1, 2},
    ),
    Territory(
      id: 1,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[],
      center: const Point(1, 0),
      neighbors: <int>{0, 3},
    ),
    Territory(
      id: 2,
      ownerIndex: 0,
      diceCount: 3,
      cells: const <Point>[],
      center: const Point(0, 1),
      neighbors: <int>{0, 3},
    ),
    Territory(
      id: 3,
      ownerIndex: 1,
      diceCount: 6,
      cells: const <Point>[],
      center: const Point(1, 1),
      neighbors: <int>{1, 2},
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'Human', isHuman: true, color: 0x4a90d9),
    Player.create(
      id: 1,
      name: 'AI',
      isHuman: false,
      color: 0xd94a4a,
      personality: AIPersonalityType.balanced,
    ),
  ];

  final GameState state = GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
  );
  state.currentPlayerIndex = 1;
  return state;
}

void main() {
  group('findPossibleMoves', () {
    test('finds all valid attacks for current player', () {
      final GameState state = _createAITestState();
      final List<AIMove> moves = findPossibleMoves(state);
      expect(moves.length, 2);
    });

    test('calculates advantage correctly', () {
      final GameState state = _createAITestState();
      final List<AIMove> moves = findPossibleMoves(state);
      final AIMove t3Attack =
          moves.firstWhere((AIMove m) => m.attackerId == 3);
      expect(t3Attack.advantage, 3);
    });
  });

  group('selectBestMove', () {
    test('picks favorable attacks', () {
      final GameState state = _createAITestState();
      final SeededRandom rng = SeededRandom(42);
      final AIMove? move = selectBestMove(state, rng);

      expect(move, isNotNull);
      expect(move!.advantage, greaterThanOrEqualTo(1));
    });

    test('returns null when no favorable attacks exist', () {
      final GameState state = _createAITestState();
      state.territories[1].dice = 1;
      state.territories[3].dice = 1;

      final SeededRandom rng = SeededRandom(42);
      final AIMove? move = selectBestMove(state, rng);
      expect(move, isNull);
    });
  });

  group('AIPlayer.chooseMoves', () {
    test('returns ordered valid candidate moves for playerIndex', () {
      final GameState state = _createAITestState();
      final List<AIMove> moves = AIPlayer.chooseMoves(state, 1);
      expect(moves, hasLength(1));
      expect(moves.first.attackerId, 3);
      expect(moves.first.defenderId, 2);
      expect(moves.first.winProbability, greaterThan(0.5));
    });
  });

  group('executeAITurn', () {
    test('executes attacks and returns move list', () {
      final GameState state = _createAITestState();
      final SeededRandom rng = SeededRandom(42);
      final List<AITurnAttack> attacks = executeAITurn(state, rng);

      expect(attacks.length, greaterThanOrEqualTo(0));
      for (final AITurnAttack attack in attacks) {
        expect(attack.attackerId, isA<int>());
        expect(attack.defenderId, isA<int>());
      }
    });

    test('does not make invalid attacks', () {
      final GameState state = _createAITestState();
      final SeededRandom rng = SeededRandom(42);
      final List<AITurnAttack> attacks = executeAITurn(state, rng);

      for (final AITurnAttack attack in attacks) {
        expect(attack.attackerId, isNot(attack.defenderId));
      }
    });

    test('respects maxAttacksPerTurn for cautious personality', () {
      final GameState state = _createAITestState();
      state.territories[1].dice = 8;
      state.territories[3].dice = 8;
      state.territories[0].dice = 1;
      state.territories[2].dice = 1;
      state.players[1].personality = AIPersonalityType.cautious;

      final SeededRandom rng = SeededRandom(42);
      final List<AITurnAttack> attacks = executeAITurn(state, rng);
      expect(
        attacks.length,
        lessThanOrEqualTo(
          personalities[AIPersonalityType.cautious]!.maxAttacksPerTurn,
        ),
      );
    });

    test('reckless personality attacks even at disadvantage', () {
      final GameState state = _createAITestState();
      state.territories[1].dice = 2;
      state.territories[3].dice = 3;
      state.territories[0].dice = 4;
      state.territories[2].dice = 4;
      state.players[1].personality = AIPersonalityType.reckless;

      final SeededRandom rng = SeededRandom(42);
      final List<AITurnAttack> attacks = executeAITurn(state, rng);
      expect(attacks.length, greaterThan(0));
    });

    test('turtle personality attacks very rarely', () {
      final GameState state = _createAITestState();
      state.territories[1].dice = 4;
      state.territories[3].dice = 4;
      state.territories[0].dice = 3;
      state.territories[2].dice = 3;
      state.players[1].personality = AIPersonalityType.turtle;

      final SeededRandom rng = SeededRandom(42);
      final List<AITurnAttack> attacks = executeAITurn(state, rng);
      expect(attacks, isEmpty);
    });
  });

  group('effectiveAdvantage', () {
    test('returns raw difference with no power-ups', () {
      expect(effectiveAdvantage(5, 3), 2);
    });

    test('adds +2 for charge on attacker', () {
      expect(effectiveAdvantage(5, 3, PowerUpType.charge), 4);
    });

    test('subtracts 3 for shield on defender', () {
      expect(effectiveAdvantage(5, 3, null, PowerUpType.shield), -1);
    });

    test('handles both charge and shield', () {
      expect(
        effectiveAdvantage(5, 3, PowerUpType.charge, PowerUpType.shield),
        1,
      );
    });
  });

  group('findPossibleMoves with power-ups', () {
    test('accounts for charge power-up in advantage', () {
      final GameState state = _createAITestState();
      state.territories[3].powerUp = PowerUpType.charge;
      final List<AIMove> moves = findPossibleMoves(state);
      final AIMove t3Attack =
          moves.firstWhere((AIMove m) => m.attackerId == 3);
      expect(t3Attack.advantage, 5);
    });

    test('accounts for shield power-up on defender', () {
      final GameState state = _createAITestState();
      state.territories[2].powerUp = PowerUpType.shield;
      final List<AIMove> moves = findPossibleMoves(state);
      final AIMove t3Attack = moves.firstWhere(
        (AIMove m) => m.attackerId == 3 && m.defenderId == 2,
      );
      expect(t3Attack.advantage, 0);
    });
  });

  group('useAIPowerUps', () {
    test('uses reinforce power-ups and returns action', () {
      final GameState state = _createAITestState();
      state.powerUpsEnabled = true;
      state.territories[1].powerUp = PowerUpType.reinforce;
      final int before = state.territories[1].dice;
      final List<PowerUpResult> results = useAIPowerUps(state);
      expect(results, hasLength(1));
      expect(
        results.first.action,
        const PowerUpAction(
          type: 'reinforce',
          territoryId: 1,
          playerId: 1,
        ),
      );
      expect(results.first.description, contains('reinforced'));
      expect(state.territories[1].dice, before + 2);
      expect(state.territories[1].powerUp, isNull);
    });

    test('uses fortify to move dice to frontier territory', () {
      final GameState state = _createAITestState();
      state.powerUpsEnabled = true;
      state.territories[3].powerUp = PowerUpType.fortify;
      state.territories[3].dice = 6;
      state.territories[1].dice = 2;
      final List<PowerUpResult> results = useAIPowerUps(state);
      expect(results, hasLength(1));
      expect(results.first.action, isNotNull);
      expect(results.first.action!.type, 'fortify');
      expect(results.first.description, contains('fortified'));
      expect(state.territories[3].powerUp, isNull);
      expect(state.territories[3].dice, lessThan(6));
      expect(state.territories[1].dice, greaterThan(2));
    });

    test('discards unusable power-ups with null action', () {
      final GameState state = _createAITestState();
      state.powerUpsEnabled = true;
      state.territories[1].powerUp = PowerUpType.reinforce;
      state.territories[1].dice = 8;
      final List<PowerUpResult> results = useAIPowerUps(state);
      expect(results, hasLength(1));
      expect(results.first.action, isNull);
      expect(results.first.description, contains('discarded'));
      expect(state.territories[1].powerUp, isNull);
    });
  });
}
