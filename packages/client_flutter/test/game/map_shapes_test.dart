import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/map_shapes.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('MapShapes', () {
    for (final MapShape shape in MapShape.values) {
      test('generates valid dimensions for ${shape.name}', () {
        final List<List<bool>> mask = getShapeMask(shape, 20, 16);
        expect(mask.length, equals(16));
        expect(mask[0].length, equals(20));

        int trueCount = 0;
        for (final List<bool> row in mask) {
          for (final bool cell in row) {
            if (cell) trueCount++;
          }
        }
        expect(trueCount, greaterThan(0));
        expect(trueCount, lessThanOrEqualTo(20 * 16));
      });
    }

    group('islands shape', () {
      test('creates land and water regions with balanced fill ratio', () {
        final List<List<bool>> mask = getShapeMask(MapShape.islands, 20, 16);
        const int totalCells = 20 * 16;
        int landCount = 0;
        for (final List<bool> row in mask) {
          for (final bool cell in row) {
            if (cell) landCount++;
          }
        }
        final double fillRatio = landCount / totalCells;
        expect(fillRatio, greaterThan(0.35));
        expect(fillRatio, lessThan(0.65));
      });

      test('ensures all active cells form a single connected component via BFS', () {
        const List<(int, int)> dimensions = <(int, int)>[
          (20, 16),
          (15, 12),
          (28, 22),
          (32, 24),
        ];
        for (final (int cols, int rows) in dimensions) {
          final List<List<bool>> mask = getShapeMask(
            MapShape.islands,
            cols,
            rows,
          );
          (int, int)? start;
          int totalLand = 0;

          for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
              if (mask[r][c]) {
                totalLand++;
                start ??= (r, c);
              }
            }
          }

          expect(start, isNotNull);
          expect(totalLand, greaterThan(0));

          final List<List<bool>> visited = List<List<bool>>.generate(
            rows,
            (_) => List<bool>.filled(cols, false),
          );
          final List<(int, int)> queue = <(int, int)>[start!];
          visited[start.$1][start.$2] = true;
          int visitedCount = 0;

          int head = 0;
          while (head < queue.length) {
            final (int cr, int cc) = queue[head++];
            visitedCount++;

            const List<(int, int)> dirs = <(int, int)>[
              (-1, 0),
              (1, 0),
              (0, -1),
              (0, 1),
            ];
            for (final (int dr, int dc) in dirs) {
              final int nr = cr + dr;
              final int nc = cc + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                if (mask[nr][nc] && !visited[nr][nc]) {
                  visited[nr][nc] = true;
                  queue.add((nr, nc));
                }
              }
            }
          }

          expect(visitedCount, equals(totalLand));
        }
      });

      test('generates playable maps in MapGenerator for square and hex grids', () {
        final SeededRandom rng1 = SeededRandom(12345);
        final GeneratedMap squareMap = generateMap(
          20,
          rng1,
          gridType: GridType.square,
          shape: MapShape.islands,
        );
        expect(squareMap.territories.length, greaterThanOrEqualTo(15));
        final List<int> squareNodes = <int>[
          for (final Territory t in squareMap.territories) t.id,
        ];
        final List<List<int>> squareComponents = findConnectedComponents(
          squareNodes,
          squareMap.adjacency,
        );
        expect(squareComponents.length, equals(1));

        final SeededRandom rng2 = SeededRandom(67890);
        final GeneratedMap hexMap = generateMap(
          20,
          rng2,
          gridType: GridType.hex,
          shape: MapShape.islands,
        );
        expect(hexMap.territories.length, greaterThanOrEqualTo(15));
        final List<int> hexNodes = <int>[
          for (final Territory t in hexMap.territories) t.id,
        ];
        final List<List<int>> hexComponents = findConnectedComponents(
          hexNodes,
          hexMap.adjacency,
        );
        expect(hexComponents.length, equals(1));
      });
    });
  });
}
