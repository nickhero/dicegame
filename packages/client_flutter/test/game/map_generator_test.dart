import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/map_shapes.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('generateMap', () {
    test('generates the requested number of territories', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      expect(result.territories.length, equals(28));
    });

    test('every territory has at least one neighbor', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      for (final Territory t in result.territories) {
        expect(t.neighbors.length, greaterThanOrEqualTo(1));
      }
    });

    test('adjacency is symmetric', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      for (final Territory t in result.territories) {
        for (final int nId in t.neighbors) {
          expect(result.adjacency[nId]!.contains(t.id), isTrue);
        }
      }
    });

    test('every territory has cells and no cell belongs to two territories', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      final Set<String> cellSet = <String>{};
      for (final Territory t in result.territories) {
        expect(t.cells, isNotEmpty);
        for (final Point c in t.cells) {
          final String key = '${c.x},${c.y}';
          expect(cellSet.contains(key), isFalse);
          cellSet.add(key);
        }
      }
    });

    test('is deterministic with same seed', () {
      final GeneratedMap map1 = generateMap(20, SeededRandom(42));
      final GeneratedMap map2 = generateMap(20, SeededRandom(42));
      expect(map1.territories.length, equals(map2.territories.length));
      for (int i = 0; i < map1.territories.length; i++) {
        expect(map1.territories[i].center, equals(map2.territories[i].center));
        expect(
          map1.territories[i].neighbors,
          equals(map2.territories[i].neighbors),
        );
      }
    });

    test('works with different territory counts', () {
      for (final int count in <int>[10, 15, 20, 25, 30]) {
        final SeededRandom rng = SeededRandom(count);
        final GeneratedMap result = generateMap(count, rng);
        expect(result.territories.length, greaterThanOrEqualTo(count - 5));
        expect(result.territories.length, lessThanOrEqualTo(count));
      }
    });
  });

  group('generateMap (hex grid)', () {
    test('generates valid hex territories with symmetric adjacency', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(
        28,
        rng,
        gridType: GridType.hex,
      );
      expect(result.territories, isNotEmpty);
      final Set<String> cellSet = <String>{};
      for (final Territory t in result.territories) {
        expect(t.cells, isNotEmpty);
        expect(t.gridType, equals(GridType.hex));
        expect(t.neighbors.length, greaterThanOrEqualTo(1));
        expect(t.neighbors.length, lessThanOrEqualTo(6 * t.cells.length));
        for (final int nId in t.neighbors) {
          expect(result.adjacency[nId]!.contains(t.id), isTrue);
        }
        for (final Point c in t.cells) {
          final String key = '${c.x},${c.y}';
          expect(cellSet.contains(key), isFalse);
          cellSet.add(key);
        }
      }
    });
  });

  group('assignTerritories & assignTerritoriesBalanced', () {
    test('assignTerritories assigns all territories evenly and dice in 2..4', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      assignTerritories(result.territories, 4, rng);

      final List<int> counts = <int>[0, 0, 0, 0];
      for (final Territory t in result.territories) {
        expect(t.owner, greaterThanOrEqualTo(0));
        expect(t.owner, lessThan(4));
        expect(t.dice, greaterThanOrEqualTo(2));
        expect(t.dice, lessThanOrEqualTo(4));
        counts[t.owner]++;
      }
      expect(counts, equals(<int>[7, 7, 7, 7]));
    });

    test('assignTerritoriesBalanced allocates 3 * territoryCount dice per player', () {
      final SeededRandom rng = SeededRandom(42);
      final GeneratedMap result = generateMap(28, rng);
      assignTerritoriesBalanced(result.territories, 4, rng);

      for (int p = 0; p < 4; p++) {
        final List<Territory> owned = <Territory>[
          for (final Territory t in result.territories)
            if (t.ownerIndex == p) t,
        ];
        expect(owned.length, equals(7));
        final int totalDice = owned.fold<int>(
          0,
          (int sum, Territory t) => sum + t.diceCount,
        );
        expect(totalDice, equals(21));
        for (final Territory t in owned) {
          expect(t.diceCount, inInclusiveRange(1, 8));
        }
      }
    });
  });

  group('generateMap (map shapes)', () {
    for (final MapShape shape in MapShape.values) {
      test('${shape.name} shape produces valid connected territories', () {
        final SeededRandom rng = SeededRandom(42);
        final GeneratedMap result = generateMap(
          20,
          rng,
          gridType: GridType.square,
          shape: shape,
        );
        expect(result.territories, isNotEmpty);
        expect(GraphUtils.isGraphConnected(result.territories), isTrue);
        for (final Territory t in result.territories) {
          expect(t.cells, isNotEmpty);
          expect(t.neighbors.length, greaterThanOrEqualTo(1));
          for (final int nId in t.neighbors) {
            expect(result.adjacency[nId]!.contains(t.id), isTrue);
          }
        }
      });
    }

    test('diamond shape has fewer cells than rectangle', () {
      final GeneratedMap rectResult = generateMap(
        20,
        SeededRandom(42),
        gridType: GridType.square,
        shape: MapShape.rectangle,
      );
      final GeneratedMap diamondResult = generateMap(
        20,
        SeededRandom(42),
        gridType: GridType.square,
        shape: MapShape.diamond,
      );
      final int rectCells = rectResult.territories.fold<int>(
        0,
        (int s, Territory t) => s + t.cells.length,
      );
      final int diamondCells = diamondResult.territories.fold<int>(
        0,
        (int s, Territory t) => s + t.cells.length,
      );
      expect(diamondCells, lessThan(rectCells));
    });

    test('ring shape has empty center', () {
      final List<List<bool>> mask = getShapeMask(
        MapShape.ring,
        gridCols,
        gridRows,
      );
      const int centerCol = (gridCols - 1) ~/ 2;
      const int centerRow = (gridRows - 1) ~/ 2;
      expect(mask[centerRow][centerCol], isFalse);
      expect(mask[centerRow][centerCol + 1], isFalse);
    });

    test('continent shape has a bridge connecting two land masses', () {
      final List<List<bool>> mask = getShapeMask(
        MapShape.continent,
        gridCols,
        gridRows,
      );
      final int splitCol = (gridCols * 0.4).floor();
      final int gapLeft = splitCol - 1;
      final int gapRight = splitCol;
      const int bridgeMidRow = gridRows ~/ 2;

      expect(mask[0][gapLeft], isFalse);
      expect(mask[0][gapRight], isFalse);
      expect(mask[bridgeMidRow - 1][gapLeft], isTrue);
      expect(mask[bridgeMidRow - 1][gapRight], isTrue);
      expect(mask[bridgeMidRow][gapLeft], isTrue);
      expect(mask[bridgeMidRow][gapRight], isTrue);
      expect(mask[0][0], isTrue);
      expect(mask[0][gridCols - 1], isTrue);
    });
  });
}
