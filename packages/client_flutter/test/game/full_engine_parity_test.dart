import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 01.7 — Engine Parity & Determinism Test Suite', () {
    test('seed 42 produces bit-for-bit identical initial state and full match trace as TypeScript', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap generated = generateMap(
        28,
        rng,
        gridType: GridType.square,
        shape: MapShape.rectangle,
      );
      assignTerritories(generated.territories, 4, rng);

      const List<int> expectedInitialOwners = <int>[
        0, 0, 1, 0, 3, 0, 2, 3, 1, 1, 3, 2, 2, 2,
        2, 1, 1, 3, 2, 3, 0, 1, 3, 0, 1, 0, 2, 3,
      ];
      const List<int> expectedInitialDice = <int>[
        2, 2, 4, 2, 3, 3, 4, 2, 3, 2, 2, 2, 4, 4,
        3, 3, 3, 3, 2, 3, 3, 3, 2, 3, 2, 4, 3, 2,
      ];
      const List<int> expectedCellCounts = <int>[
        16, 9, 10, 14, 6, 12, 5, 3, 12, 12, 15, 7, 16, 10,
        10, 32, 25, 4, 15, 6, 2, 3, 8, 13, 14, 15, 17, 9,
      ];

      expect(
        generated.territories.map((Territory t) => t.ownerIndex).toList(),
        equals(expectedInitialOwners),
      );
      expect(
        generated.territories.map((Territory t) => t.diceCount).toList(),
        equals(expectedInitialDice),
      );
      expect(
        generated.territories.map((Territory t) => t.cells.length).toList(),
        equals(expectedCellCounts),
      );
      expect(generated.territories[0].center, equals(const Point(264, 316)));
      expect(
        generated.territories[0].neighbors.toList()..sort(),
        equals(<int>[5, 8, 22, 26]),
      );

      final List<Player> players = List<Player>.generate(
        4,
        (int i) => Player.create(
          id: i,
          name: 'P$i',
          isHuman: i == 0,
          color: playerColors[i],
        ),
      );
      final GameState state = GameState.initial(
        territories: generated.territories,
        players: players,
        adjacency: generated.adjacency,
        seed: 42,
      );

      for (int step = 0; step < 200 && state.winner == null; step++) {
        bool attacked = true;
        while (attacked && state.winner == null) {
          attacked = false;
          for (final Territory t in state.territories) {
            if (t.ownerIndex != state.currentPlayerIndex || t.diceCount <= 1) {
              continue;
            }
            final List<int> sortedNeighbors = t.neighbors.toList()..sort();
            for (final int nId in sortedNeighbors) {
              final Territory def = state.territories[nId];
              if (def.ownerIndex != t.ownerIndex &&
                  t.diceCount >= def.diceCount) {
                executeAttack(state, t.id, nId, random: rng);
                attacked = true;
                break;
              }
            }
            if (attacked) break;
          }
        }
        if (state.winner == null) {
          endTurn(state, rng);
        }
      }

      expect(state.turnNumber, equals(26));
      expect(state.currentPlayerIndex, equals(3));
      expect(state.winner, equals(3));
      expect(state.phase, equals(GamePhase.gameOver));
      expect(
        state.territories.every((Territory t) => t.ownerIndex == 3),
        isTrue,
      );
      expect(
        state.territories.map((Territory t) => t.diceCount).toList(),
        equals(<int>[
          8, 2, 1, 1, 1, 8, 1, 1, 1, 3, 1, 1, 5, 8,
          8, 3, 3, 1, 8, 8, 8, 8, 8, 1, 2, 8, 8, 5,
        ]),
      );
    });

    test('headless simulation invariants hold across multiple seeds and map shapes', () {
      for (final int seed in <int>[7, 42, 99, 1337, 2026]) {
        final SeededRandom rng = SeededRandom(seed);
        final GeneratedMap generated = generateMap(
          24,
          rng,
          gridType: seed.isEven ? GridType.square : GridType.hex,
          shape: MapShape.values[seed % MapShape.values.length],
        );
        assignTerritories(generated.territories, 4, rng);

        expect(GraphUtils.isGraphConnected(generated.territories), isTrue);

        final List<Player> players = List<Player>.generate(
          4,
          (int i) => Player.create(
            id: i,
            name: 'Player $i',
            isHuman: false,
            color: playerColors[i],
          ),
        );
        final GameState state = GameState.initial(
          territories: generated.territories,
          players: players,
          adjacency: generated.adjacency,
          seed: seed,
        );

        int steps = 0;
        while (state.winner == null && steps < 500) {
          steps++;
          bool attacked = true;
          while (attacked && state.winner == null) {
            attacked = false;
            for (final Territory t in state.territories) {
              if (!canAttackFrom(t.id, state)) continue;
              final List<Territory> targets = getValidTargets(t.id, state)
                ..sort((Territory a, Territory b) => a.id.compareTo(b.id));
              for (final Territory target in targets) {
                if (t.diceCount >= target.diceCount) {
                  executeAttack(state, t.id, target.id, random: rng);
                  attacked = true;
                  break;
                }
              }
              if (attacked) break;
            }
          }
          if (state.winner == null) {
            endTurn(state, rng);
          }

          for (final Territory t in state.territories) {
            expect(t.center.x.isNaN, isFalse);
            expect(t.center.y.isNaN, isFalse);
            expect(t.diceCount, inInclusiveRange(1, maxDicePerTerritory));
            expect(t.ownerIndex, inInclusiveRange(0, 3));
            expect(t.neighbors, isNotEmpty);
          }
        }

        expect(state.winner, isNotNull);
        expect(state.phase, equals(GamePhase.gameOver));
      }
    });
  });
}
