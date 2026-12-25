import 'package:client_flutter/game/engine/ai_player.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _makeGameState([int playerCount = 4]) {
  final List<Player> players = List<Player>.generate(
    playerCount,
    (int i) => Player.create(
      id: i,
      name: i == 0 ? 'Human' : 'Bot-$i',
      isHuman: i == 0,
      color: 0xffffff,
      personality: i == 0 ? null : AIPersonalityType.balanced,
    ),
  );

  final List<Territory> territories = List<Territory>.generate(
    20,
    (int i) => Territory(
      id: i,
      ownerIndex: i % playerCount,
      diceCount: 3,
      cells: const <Point>[],
      center: const Point(0, 0),
      neighbors: <int>{i < 19 ? i + 1 : 0},
    ),
  );

  final Map<int, Set<int>> adjacency = <int, Set<int>>{
    for (final Territory t in territories) t.id: Set<int>.of(t.neighbors),
  };

  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
  );
}

void main() {
  group('Alliance state creation', () {
    test('initializes with empty alliances and proposals', () {
      final AllianceState state = createAllianceState(4);
      expect(state.alliances, isEmpty);
      expect(state.proposals, isEmpty);
    });

    test('initializes reputation at 50 for all players', () {
      final AllianceState state = createAllianceState(4);
      for (int i = 0; i < 4; i++) {
        expect(state.reputation[i], 50);
      }
    });

    test('initializes empty betrayals', () {
      final AllianceState state = createAllianceState(4);
      expect(state.betrayals, isEmpty);
    });
  });

  group('areAllied', () {
    late AllianceState state;

    setUp(() {
      state = createAllianceState(4);
    });

    test('returns false when no alliances exist', () {
      expect(areAllied(state, 0, 1), isFalse);
    });

    test('returns true for allied players', () {
      formAlliance(state, 0, 1, 1);
      expect(areAllied(state, 0, 1), isTrue);
    });

    test('is symmetric', () {
      formAlliance(state, 0, 1, 1);
      expect(areAllied(state, 1, 0), isTrue);
    });

    test('returns false for non-allied players', () {
      formAlliance(state, 0, 1, 1);
      expect(areAllied(state, 0, 2), isFalse);
    });
  });

  group('getAllies', () {
    test('returns empty for player with no alliances', () {
      final AllianceState state = createAllianceState(4);
      expect(getAllies(state, 0), isEmpty);
    });

    test('returns ally IDs', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      formAlliance(state, 0, 2, 1);
      final List<int> allies = getAllies(state, 0);
      expect(allies, contains(1));
      expect(allies, contains(2));
      expect(allies, hasLength(2));
    });
  });

  group('formAlliance', () {
    test('creates an alliance', () {
      final AllianceState state = createAllianceState(4);
      final AlliancePact alliance = formAlliance(state, 0, 1, 5, 3);
      expect(alliance.player1, 0);
      expect(alliance.player2, 1);
      expect(alliance.createdTurn, 5);
      expect(alliance.duration, 3);
      expect(alliance.isActive, isTrue);
      expect(state.alliances, hasLength(1));
    });

    test('normalizes player order (lower id first)', () {
      final AllianceState state = createAllianceState(4);
      final AlliancePact alliance = formAlliance(state, 3, 1, 1);
      expect(alliance.player1, 1);
      expect(alliance.player2, 3);
    });

    test('replaces existing alliance between same players', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1, 3);
      formAlliance(state, 0, 1, 5, 10);
      expect(state.alliances, hasLength(1));
      expect(state.alliances.first.duration, 10);
    });

    test('uses default duration of 5', () {
      final AllianceState state = createAllianceState(4);
      final AlliancePact alliance = formAlliance(state, 0, 1, 1);
      expect(alliance.duration, 5);
    });
  });

  group('breakAlliance', () {
    test('removes the alliance', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      expect(areAllied(state, 0, 1), isFalse);
      expect(state.alliances, isEmpty);
    });

    test('applies reputation penalty to breaker', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      expect(state.reputation[0], 25);
    });

    test('does not penalize the other player', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      expect(state.reputation[1], 50);
    });

    test('tracks betrayal count', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      expect(state.betrayals['0-1'], 1);
    });

    test('reputation does not go below 0', () {
      final AllianceState state = createAllianceState(4);
      state.reputation[0] = 10;
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      expect(state.reputation[0], 0);
    });

    test('increments betrayal count on repeated betrayals', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      breakAlliance(state, 0, 1);
      formAlliance(state, 0, 1, 5);
      breakAlliance(state, 0, 1);
      expect(state.betrayals['0-1'], 2);
    });
  });

  group('wouldBreakAlliance & canAttack enforcement', () {
    test('returns true if attacker is allied with defender', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      expect(wouldBreakAlliance(state, 0, 1), isTrue);
    });

    test('returns false if not allied', () {
      final AllianceState state = createAllianceState(4);
      expect(wouldBreakAlliance(state, 0, 1), isFalse);
    });

    test('canAttack returns false for allied targets when checkAlliances is true', () {
      final GameState gameState = _makeGameState();
      gameState.allianceState = createAllianceState(4);
      formAlliance(gameState.allianceState!, 0, 1, 1);
      expect(canAttack(gameState, 0, 1), isFalse);
    });
  });

  group('tickAlliances', () {
    test('decrements alliance duration', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      final SeededRandom rng = SeededRandom(42);
      formAlliance(allianceState, 0, 1, 1, 3);
      tickAlliances(allianceState, gameState, rng);
      expect(allianceState.alliances.first.duration, 2);
    });

    test('expires alliances at 0 duration', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      final SeededRandom rng = SeededRandom(42);
      formAlliance(allianceState, 0, 1, 1, 1);
      final AllianceTickResult result =
          tickAlliances(allianceState, gameState, rng);
      expect(allianceState.alliances, isEmpty);
      expect(result.expired, hasLength(1));
    });

    test('gives reputation bonus for honored pacts', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      final SeededRandom rng = SeededRandom(42);
      formAlliance(allianceState, 0, 1, 1, 1);
      tickAlliances(allianceState, gameState, rng);
      expect(allianceState.reputation[0], 55);
      expect(allianceState.reputation[1], 55);
    });

    test('reputation caps at 100', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      final SeededRandom rng = SeededRandom(42);
      allianceState.reputation[0] = 98;
      formAlliance(allianceState, 0, 1, 1, 1);
      tickAlliances(allianceState, gameState, rng);
      expect(allianceState.reputation[0], 100);
    });

    test('clears expired proposals without createdTurn', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      final SeededRandom rng = SeededRandom(42);
      allianceState.proposals.add(
        const AllianceProposal(
          proposalId: 'old-id',
          fromPlayer: 1,
          toPlayer: 0,
          duration: 5,
        ),
      );
      tickAlliances(allianceState, gameState, rng);
      final bool hasOld = allianceState.proposals
          .any((AllianceProposal p) => p.proposalId == 'old-id');
      expect(hasOld, isFalse);
    });
  });

  group('generateAIProposal', () {
    test('generates proposals for AI players', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();

      bool found = false;
      for (int seed = 1; seed < 100; seed++) {
        final SeededRandom testRng = SeededRandom(seed);
        final AllianceProposal? proposal = generateAIProposal(
          allianceState,
          gameState,
          1,
          AIPersonalityType.cautious,
          testRng,
        );
        if (proposal != null) {
          expect(proposal.fromPlayer, 1);
          found = true;
          break;
        }
      }
      expect(found, isTrue);
    });

    test('cautious AI proposes more often than reckless', () {
      final GameState gameState = _makeGameState();

      int cautiousCount = 0;
      int recklessCount = 0;
      for (int seed = 1; seed <= 2000000; seed += 3971) {
        if (generateAIProposal(
              createAllianceState(4),
              gameState,
              1,
              AIPersonalityType.cautious,
              SeededRandom(seed),
            ) !=
            null) {
          cautiousCount++;
        }
        if (generateAIProposal(
              createAllianceState(4),
              gameState,
              1,
              AIPersonalityType.reckless,
              SeededRandom(seed),
            ) !=
            null) {
          recklessCount++;
        }
      }
      expect(cautiousCount, greaterThan(recklessCount));
    });

    test('returns null if player already has an ally', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      formAlliance(allianceState, 1, 2, 1);

      for (int seed = 1; seed <= 50; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          allianceState,
          gameState,
          1,
          AIPersonalityType.cautious,
          SeededRandom(seed),
        );
        expect(proposal, isNull);
      }
    });

    test('does not propose to players with low reputation', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      for (int i = 0; i < 4; i++) {
        if (i != 1) allianceState.reputation[i] = 10;
      }

      for (int seed = 1; seed <= 50; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          allianceState,
          gameState,
          1,
          AIPersonalityType.cautious,
          SeededRandom(seed),
        );
        expect(proposal, isNull);
      }
    });

    test('avoids players with 2+ betrayals', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      allianceState.betrayals['1-2'] = 2;
      allianceState.betrayals['1-3'] = 2;

      for (int seed = 1; seed <= 50; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          allianceState,
          gameState,
          1,
          AIPersonalityType.cautious,
          SeededRandom(seed),
        );
        if (proposal != null && proposal.toPlayer != 0) {
          expect(proposal.toPlayer, isNot(2));
          expect(proposal.toPlayer, isNot(3));
        }
      }
    });

    test('player 0 never proposes to self', () {
      final GameState gameState = _makeGameState();
      gameState.players[0].isHuman = false;
      gameState.players[0].personality = AIPersonalityType.balanced;

      for (int seed = 1; seed <= 200; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          createAllianceState(4),
          gameState,
          0,
          AIPersonalityType.balanced,
          SeededRandom(seed),
        );
        if (proposal != null) {
          expect(proposal.toPlayer, isNot(0));
          expect(proposal.fromPlayer, 0);
        }
      }
    });

    test('in spectator mode, player 0 can propose to other AI players', () {
      final GameState gameState = _makeGameState();
      for (final Player p in gameState.players) {
        p.isHuman = false;
        p.personality = p.personality ?? AIPersonalityType.balanced;
      }

      bool found = false;
      for (int seed = 1; seed <= 200; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          createAllianceState(4),
          gameState,
          0,
          AIPersonalityType.balanced,
          SeededRandom(seed),
        );
        if (proposal != null) {
          expect(proposal.fromPlayer, 0);
          expect(proposal.toPlayer, isNot(0));
          found = true;
          break;
        }
      }
      expect(found, isTrue);
    });

    test('skips propose-to-human block when player 0 is not human', () {
      final GameState gameState = _makeGameState();
      gameState.players[0].isHuman = false;
      gameState.players[0].personality = AIPersonalityType.balanced;
      gameState.players[1].isAlive = false;
      gameState.players[2].isAlive = false;
      gameState.players[3].isAlive = false;

      for (int seed = 1; seed <= 100; seed++) {
        final AllianceProposal? proposal = generateAIProposal(
          createAllianceState(4),
          gameState,
          1,
          AIPersonalityType.cautious,
          SeededRandom(seed),
        );
        expect(proposal, isNull);
      }
    });
  });

  group('aiWouldAcceptProposal', () {
    test('cautious AI accepts proposals', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      gameState.players[1].personality = AIPersonalityType.cautious;
      const AllianceProposal proposal = AllianceProposal(
        fromPlayer: 2,
        toPlayer: 1,
        duration: 5,
      );
      expect(
        aiWouldAcceptProposal(allianceState, gameState, proposal),
        isTrue,
      );
    });

    test('reckless AI rejects proposals', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      gameState.players[1].personality = AIPersonalityType.reckless;
      const AllianceProposal proposal = AllianceProposal(
        fromPlayer: 2,
        toPlayer: 1,
        duration: 5,
      );
      expect(
        aiWouldAcceptProposal(allianceState, gameState, proposal),
        isFalse,
      );
    });

    test('rejects if proposer has low reputation', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      gameState.players[1].personality = AIPersonalityType.cautious;
      allianceState.reputation[2] = 10;
      const AllianceProposal proposal = AllianceProposal(
        fromPlayer: 2,
        toPlayer: 1,
        duration: 5,
      );
      expect(
        aiWouldAcceptProposal(allianceState, gameState, proposal),
        isFalse,
      );
    });

    test('rejects if already has an ally', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      gameState.players[1].personality = AIPersonalityType.cautious;
      formAlliance(allianceState, 1, 3, 1);
      const AllianceProposal proposal = AllianceProposal(
        fromPlayer: 2,
        toPlayer: 1,
        duration: 5,
      );
      expect(
        aiWouldAcceptProposal(allianceState, gameState, proposal),
        isFalse,
      );
    });
  });

  group('aiWouldBreakAlliance', () {
    test('reckless AI breaks alliances', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      expect(
        aiWouldBreakAlliance(
          allianceState,
          gameState,
          1,
          AIPersonalityType.reckless,
        ),
        isTrue,
      );
    });

    test('cautious AI does not break alliances', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      expect(
        aiWouldBreakAlliance(
          allianceState,
          gameState,
          1,
          AIPersonalityType.cautious,
        ),
        isFalse,
      );
    });

    test('aggressive AI breaks when dominant', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      for (int i = 0; i < 10; i++) {
        gameState.territories[i].owner = 1;
      }
      expect(
        aiWouldBreakAlliance(
          allianceState,
          gameState,
          1,
          AIPersonalityType.aggressive,
        ),
        isTrue,
      );
    });

    test('aggressive AI does not break when not dominant', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      expect(
        aiWouldBreakAlliance(
          allianceState,
          gameState,
          1,
          AIPersonalityType.aggressive,
        ),
        isFalse,
      );
    });
  });

  group('cleanupDeadPlayerAlliances', () {
    test('removes alliances involving the dead player', () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 1, 1);
      formAlliance(state, 1, 2, 1);
      formAlliance(state, 2, 3, 1);
      cleanupDeadPlayerAlliances(state, 1);
      expect(areAllied(state, 0, 1), isFalse);
      expect(areAllied(state, 1, 2), isFalse);
      expect(areAllied(state, 2, 3), isTrue);
      expect(state.alliances, hasLength(1));
    });

    test('removes proposals to/from the dead player', () {
      final AllianceState state = createAllianceState(4);
      state.proposals.addAll(const <AllianceProposal>[
        AllianceProposal(fromPlayer: 1, toPlayer: 2, duration: 5),
        AllianceProposal(fromPlayer: 3, toPlayer: 1, duration: 5),
        AllianceProposal(fromPlayer: 2, toPlayer: 3, duration: 5),
      ]);
      cleanupDeadPlayerAlliances(state, 1);
      expect(state.proposals, hasLength(1));
      expect(state.proposals.first.fromPlayer, 2);
      expect(state.proposals.first.toPlayer, 3);
    });

    test("preserves other players' alliances", () {
      final AllianceState state = createAllianceState(4);
      formAlliance(state, 0, 2, 1);
      formAlliance(state, 2, 3, 1);
      cleanupDeadPlayerAlliances(state, 1);
      expect(areAllied(state, 0, 2), isTrue);
      expect(areAllied(state, 2, 3), isTrue);
      expect(state.alliances, hasLength(2));
    });

    test('preserves reputation and betrayal history', () {
      final AllianceState state = createAllianceState(4);
      state.reputation[1] = 30;
      state.betrayals['0-1'] = 2;
      formAlliance(state, 0, 1, 1);
      cleanupDeadPlayerAlliances(state, 1);
      expect(state.reputation[1], 30);
      expect(state.betrayals['0-1'], 2);
    });
  });

  group('tickAlliances cleans up dead players and 2-player stalemates', () {
    test('removes alliances where a player is dead', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      formAlliance(allianceState, 1, 2, 1, 5);
      gameState.players[2].isAlive = false;
      final SeededRandom rng = SeededRandom(42);
      tickAlliances(allianceState, gameState, rng);
      expect(areAllied(allianceState, 1, 2), isFalse);
    });

    test('breaks all alliances when only 2 players are alive', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      formAlliance(allianceState, 0, 1, 1, 10);
      gameState.players[2].isAlive = false;
      gameState.players[3].isAlive = false;
      final SeededRandom rng = SeededRandom(42);
      final AllianceTickResult result =
          tickAlliances(allianceState, gameState, rng);
      expect(areAllied(allianceState, 0, 1), isFalse);
      expect(result.expired, hasLength(1));
    });

    test('does not propose alliances when only 2 players alive', () {
      final AllianceState allianceState = createAllianceState(4);
      final GameState gameState = _makeGameState();
      gameState.players[2].isAlive = false;
      gameState.players[3].isAlive = false;
      gameState.players[1].personality = AIPersonalityType.cautious;
      final AllianceProposal? proposal = generateAIProposal(
        allianceState,
        gameState,
        1,
        AIPersonalityType.cautious,
        SeededRandom(42),
      );
      expect(proposal, isNull);
    });
  });

  group('Alliance integration with AI', () {
    test('AI respects alliances when selecting moves', () {
      final GameState gameState = _makeGameState();
      gameState.allianceState = createAllianceState(4);
      formAlliance(gameState.allianceState!, 1, 2, 1);

      gameState.currentPlayerIndex = 1;
      gameState.players[1].personality = AIPersonalityType.cautious;

      gameState.territories[0].owner = 1;
      gameState.territories[0].dice = 8;
      gameState.territories[1].owner = 2;
      gameState.territories[1].dice = 1;

      final List<AIMove> moves = findPossibleMoves(gameState);
      final List<AIMove> attacksOnAlly = moves
          .where((AIMove m) => gameState.territories[m.defenderId].owner == 2)
          .toList();
      expect(attacksOnAlly, isEmpty);
    });

    test('reckless AI may attack allies', () {
      final GameState gameState = _makeGameState();
      gameState.allianceState = createAllianceState(4);
      formAlliance(gameState.allianceState!, 1, 2, 1);

      gameState.currentPlayerIndex = 1;
      gameState.players[1].personality = AIPersonalityType.reckless;

      gameState.territories[0].owner = 1;
      gameState.territories[0].dice = 8;
      gameState.territories[1].owner = 2;
      gameState.territories[1].dice = 1;

      final List<AIMove> moves = findPossibleMoves(gameState);
      final List<AIMove> attacksOnAlly = moves
          .where((AIMove m) => gameState.territories[m.defenderId].owner == 2)
          .toList();
      expect(attacksOnAlly, isNotEmpty);
    });

    test('full simulation completes with alliances', () {
      final SeededRandom rng = SeededRandom(12345);
      final GeneratedMap map = generateMap(20, rng);
      const List<AIPersonalityType> personalityList = <AIPersonalityType>[
        AIPersonalityType.balanced,
        AIPersonalityType.aggressive,
        AIPersonalityType.cautious,
        AIPersonalityType.reckless,
      ];
      final List<Player> players = List<Player>.generate(
        4,
        (int i) => Player.create(
          id: i,
          name: 'Bot-$i',
          isHuman: false,
          color: 0xffffff,
          personality: personalityList[i],
        ),
      );
      assignTerritories(map.territories, 4, rng);

      final GameState state = GameState.initial(
        territories: map.territories,
        players: players,
        adjacency: map.adjacency,
        allianceState: createAllianceState(4),
      );

      int turns = 0;
      int alliancesFormed = 0;

      while (state.phase != GamePhase.gameOver && turns < 500) {
        final Player cp = state.players[state.currentPlayerIndex];
        if (!cp.isAlive) {
          endTurn(state, rng);
          continue;
        }

        if (shouldAISurrender(state, cp.id)) {
          distributeSurrenderedTerritories(state, cp.id);
          if (state.phase == GamePhase.gameOver) break;
          endTurn(state, rng);
          turns++;
          continue;
        }

        for (int i = 0; i < 10; i++) {
          final AIMove? move = selectBestMove(state, rng);
          if (move == null ||
              !isValidAttack(move.attackerId, move.defenderId, state)) {
            break;
          }
          executeAttack(state, move.attackerId, move.defenderId, random: rng);
          if (state.phase == GamePhase.gameOver) break;
        }

        if (state.phase == GamePhase.gameOver) break;

        final int prevTurn = state.turnNumber;
        endTurn(state, rng);

        if (state.turnNumber > prevTurn && state.allianceState != null) {
          final AllianceTickResult result =
              tickAlliances(state.allianceState!, state, rng);

          for (final AllianceProposal proposal in result.newProposals) {
            final Player target = state.players[proposal.toPlayer];
            if (target.isAlive && target.personality != null) {
              if (aiWouldAcceptProposal(
                state.allianceState!,
                state,
                proposal,
              )) {
                formAlliance(
                  state.allianceState!,
                  proposal.fromPlayer,
                  proposal.toPlayer,
                  state.turnNumber,
                );
                alliancesFormed++;
              }
            }
          }
        }

        turns++;
      }

      expect(turns, lessThan(500));
      expect(state.phase, GamePhase.gameOver);
      expect(alliancesFormed, greaterThan(0));
    });

    test('after elimination in GameRules, alliances are cleaned up', () {
      final GameState gameState = _makeGameState();
      gameState.allianceState = createAllianceState(4);
      formAlliance(gameState.allianceState!, 1, 2, 1);
      formAlliance(gameState.allianceState!, 2, 3, 1);
      gameState.allianceState!.proposals.add(
        const AllianceProposal(fromPlayer: 2, toPlayer: 0, duration: 5),
      );

      for (final Territory t in gameState.territories) {
        if (t.owner == 2) t.owner = 0;
      }
      checkElimination(gameState);

      expect(gameState.players[2].isAlive, isFalse);
      expect(areAllied(gameState.allianceState!, 1, 2), isFalse);
      expect(areAllied(gameState.allianceState!, 2, 3), isFalse);
      expect(gameState.allianceState!.proposals, isEmpty);
    });

    test('after surrender, alliances are cleaned up', () {
      final GameState gameState = _makeGameState();
      gameState.allianceState = createAllianceState(4);
      formAlliance(gameState.allianceState!, 1, 3, 1);

      distributeSurrenderedTerritories(gameState, 3);

      expect(gameState.players[3].isAlive, isFalse);
      expect(areAllied(gameState.allianceState!, 1, 3), isFalse);
    });
  });
}
