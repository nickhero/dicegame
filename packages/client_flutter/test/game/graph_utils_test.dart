import 'package:client_flutter/game/engine/grid_system.dart';
import 'package:client_flutter/game/models/models.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('buildAdjacencyMap', () {
    test('builds bidirectional adjacency from edges', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2)],
      );
      expect(adj[0]!.contains(1), isTrue);
      expect(adj[1]!.contains(0), isTrue);
      expect(adj[1]!.contains(2), isTrue);
      expect(adj[2]!.contains(1), isTrue);
      expect(adj[0]!.contains(2), isFalse);
    });
  });

  group('areAdjacent', () {
    test('returns true for adjacent territories', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2)],
      );
      expect(areAdjacent(0, 1, adj), isTrue);
      expect(areAdjacent(1, 0, adj), isTrue);
    });

    test('returns false for non-adjacent territories', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2)],
      );
      expect(areAdjacent(0, 2, adj), isFalse);
    });

    test('returns false for non-existent nodes', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(<(int, int)>[(0, 1)]);
      expect(areAdjacent(0, 99, adj), isFalse);
    });
  });

  group('findConnectedComponents', () {
    test('finds single component when all connected', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2), (2, 3)],
      );
      final List<List<int>> components = findConnectedComponents(
        <int>[0, 1, 2, 3],
        adj,
      );
      expect(components.length, equals(1));
      expect(<int>[...components[0]]..sort(), equals(<int>[0, 1, 2, 3]));
    });

    test('finds multiple components', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (2, 3)],
      );
      final List<List<int>> components = findConnectedComponents(
        <int>[0, 1, 2, 3],
        adj,
      );
      expect(components.length, equals(2));
    });

    test('respects node filter', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2), (2, 3)],
      );
      final List<List<int>> components = findConnectedComponents(
        <int>[0, 2],
        adj,
      );
      expect(components.length, equals(2));
    });

    test('handles empty node list', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(<(int, int)>[(0, 1)]);
      final List<List<int>> components = findConnectedComponents(<int>[], adj);
      expect(components, isEmpty);
    });
  });

  group('largestContiguousGroup', () {
    test('returns size of largest connected group', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2), (3, 4)],
      );
      expect(largestContiguousGroup(<int>[0, 1, 2, 3, 4], adj), equals(3));
    });

    test('returns 1 for isolated nodes', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(<(int, int)>[(0, 1)]);
      expect(largestContiguousGroup(<int>[2], adj), equals(1));
    });

    test('returns 0 for empty list', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(<(int, int)>[]);
      expect(largestContiguousGroup(<int>[], adj), equals(0));
    });

    test('filters by provided nodes only', () {
      final Map<int, Set<int>> adj = buildAdjacencyMap(
        <(int, int)>[(0, 1), (1, 2), (2, 3), (3, 4)],
      );
      expect(largestContiguousGroup(<int>[0, 2, 4], adj), equals(1));
    });
  });

  group('GraphUtils with Territory models', () {
    test('computes player components, LCC, and whole-graph connectivity', () {
      final List<Territory> territories = <Territory>[
        Territory(id: 0, ownerIndex: 0, neighbors: <int>{1}),
        Territory(id: 1, ownerIndex: 0, neighbors: <int>{0, 2}),
        Territory(id: 2, ownerIndex: 1, neighbors: <int>{1, 3}),
        Territory(id: 3, ownerIndex: 0, neighbors: <int>{2}),
      ];

      expect(GraphUtils.isGraphConnected(territories), isTrue);
      expect(
        GraphUtils.findConnectedComponents(territories, 0).length,
        equals(2),
      );
      expect(
        GraphUtils.findLargestConnectedComponent(territories, 0),
        equals(2),
      );
      expect(
        GraphUtils.findLargestConnectedComponent(territories, 1),
        equals(1),
      );
      expect(
        GraphUtils.findLargestConnectedComponent(territories, 2),
        equals(0),
      );

      final List<Territory> disconnected = <Territory>[
        Territory(id: 0, ownerIndex: 0, neighbors: <int>{}),
        Territory(id: 1, ownerIndex: 1, neighbors: <int>{}),
      ];
      expect(GraphUtils.isGraphConnected(disconnected), isFalse);
    });
  });

  group('SquareGrid and HexGrid', () {
    test('SquareGrid 4-neighbors, 8-neighbors, and pixel roundtrip', () {
      expect(SquareGrid.neighbors4(5, 5).length, equals(4));
      expect(SquareGrid.neighbors8(5, 5).length, equals(8));

      final Point center = SquareGrid.cellToPixel(3, 4);
      expect(SquareGrid.pixelToCell(center.x, center.y), equals((3, 4)));
    });

    test('HexGrid odd-q neighbor offsets, axial/cube roundtrip, and distance', () {
      expect(HexGrid.neighbors6(2, 3).length, equals(6));
      expect(HexGrid.neighbors6(3, 3).length, equals(6));

      for (int col = 0; col < 10; col++) {
        for (int row = 0; row < 10; row++) {
          final AxialCoord axial = HexGrid.offsetToAxial(col, row);
          expect(HexGrid.axialToOffset(axial), equals((col, row)));

          final CubeCoord cube = HexGrid.offsetToCube(col, row);
          expect(cube.x + cube.y + cube.z, equals(0));
          expect(HexGrid.cubeToOffset(cube), equals((col, row)));
        }
      }

      expect(HexGrid.distance(2, 2, 2, 2), equals(0));
      for (final (int nc, int nr) in HexGrid.neighbors6(4, 4)) {
        expect(HexGrid.distance(4, 4, nc, nr), equals(1));
      }
      for (final (int nc, int nr) in HexGrid.neighbors6(5, 4)) {
        expect(HexGrid.distance(5, 4, nc, nr), equals(1));
      }
    });
  });
}
