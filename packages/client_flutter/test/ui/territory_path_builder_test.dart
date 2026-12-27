import 'dart:ui';

import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/ui/game/painters/territory_path_builder.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('TerritoryPathBuilder (Ticket 04.1)', () {
    test('calculates accurate 4-point square cell polygon', () {
      final TerritoryPathBuilder builder = TerritoryPathBuilder(
        territories: const <Territory>[],
        gridType: GridType.square,
        cellSize: 32.0,
        mapOffsetX: 100.0,
        mapOffsetY: 50.0,
      );

      final List<Offset> verts = builder.cellVertices(2, 3);
      expect(verts, hasLength(4));

      final Offset center = builder.cellCenter(2, 3);
      expect(center.dx, 100.0 + 2 * 32.0 + 16.0); // 180.0
      expect(center.dy, 50.0 + 3 * 32.0 + 16.0);  // 162.0

      final Path path = builder.cellPath(2, 3);
      final Rect bounds = path.getBounds();
      expect(bounds.width, closeTo(32.0, 0.001));
      expect(bounds.height, closeTo(32.0, 0.001));
      expect(path.contains(center), isTrue);
      expect(path.contains(Offset(center.dx + 20, center.dy)), isFalse);
    });

    test('calculates accurate 6-point regular hexagon cell polygon', () {
      final TerritoryPathBuilder builder = TerritoryPathBuilder(
        territories: const <Territory>[],
        gridType: GridType.hex,
        cellSize: 32.0,
        mapOffsetX: 0.0,
        mapOffsetY: 0.0,
      );

      final List<Offset> verts = builder.cellVertices(0, 0);
      expect(verts, hasLength(6));

      final Offset center = builder.cellCenter(0, 0);
      final Path path = builder.cellPath(0, 0);
      expect(path.contains(center), isTrue);

      final Rect bounds = path.getBounds();
      expect(bounds.height, closeTo(32.0, 0.001)); // 2 * radius = 32
      expect(bounds.width, closeTo(27.712, 0.01)); // sqrt(3) * 16 = 27.71
    });

    test('combines cell paths into territory path and caches instances', () {
      final List<Territory> territories = <Territory>[
        Territory(
          id: 0,
          ownerIndex: 0,
          cells: const <Point>[Point(0, 0), Point(1, 0), Point(0, 1)],
          neighbors: const <int>{1},
          gridType: GridType.square,
        ),
        Territory(
          id: 1,
          ownerIndex: 1,
          cells: const <Point>[Point(2, 0), Point(2, 1)],
          neighbors: const <int>{0},
          gridType: GridType.square,
        ),
      ];

      final TerritoryPathBuilder builder = TerritoryPathBuilder(
        territories: territories,
        gridType: GridType.square,
        cellSize: 32.0,
      );

      final Path p0First = builder.pathOf(0);
      final Path p0Second = builder.pathOf(0);
      expect(identical(p0First, p0Second), isTrue); // Caching verification

      // Territory 0 should contain all of its cell centers
      expect(p0First.contains(builder.cellCenter(0, 0)), isTrue);
      expect(p0First.contains(builder.cellCenter(1, 0)), isTrue);
      expect(p0First.contains(builder.cellCenter(0, 1)), isTrue);

      // Territory 0 should NOT contain territory 1's cells
      expect(p0First.contains(builder.cellCenter(2, 0)), isFalse);

      expect(builder.territoryAt(builder.cellCenter(0, 0)), 0);
      expect(builder.territoryAt(builder.cellCenter(2, 1)), 1);
      expect(builder.territoryAt(const Offset(9999, 9999)), isNull);
    });

    test('perimeterOf generates non-empty boundary stroke path', () {
      final Territory t = Territory(
        id: 0,
        cells: const <Point>[Point(2, 2)],
        gridType: GridType.square,
      );
      final TerritoryPathBuilder builder = TerritoryPathBuilder(
        territories: <Territory>[t],
        gridType: GridType.square,
      );

      final Path perim = builder.perimeterOf(0);
      expect(perim.computeMetrics().isNotEmpty, isTrue);

      final Rect bounds = perim.getBounds();
      expect(bounds.width, closeTo(32.0, 0.001));
      expect(bounds.height, closeTo(32.0, 0.001));
    });

    test('sharedBorder returns path for adjacent territories and empty for non-adjacent', () {
      final List<Territory> territories = <Territory>[
        Territory(
          id: 0,
          cells: const <Point>[Point(0, 0)],
          neighbors: const <int>{1},
        ),
        Territory(
          id: 1,
          cells: const <Point>[Point(1, 0)],
          neighbors: const <int>{0},
        ),
        Territory(
          id: 2,
          cells: const <Point>[Point(5, 5)],
          neighbors: const <int>{},
        ),
      ];

      final TerritoryPathBuilder builder = TerritoryPathBuilder(
        territories: territories,
        gridType: GridType.square,
      );

      final Path border01 = builder.sharedBorder(0, 1);
      final Path border10 = builder.sharedBorder(1, 0);
      expect(identical(border01, border10), isTrue); // Symmetric caching
      expect(border01.computeMetrics().isNotEmpty, isTrue);

      // Non-adjacent territories share no border
      final Path border02 = builder.sharedBorder(0, 2);
      expect(border02.computeMetrics().isEmpty, isTrue);
    });

    test(
      'visual centroid lies strictly inside territory polygon for 100 generated maps across all shapes and grids',
      () {
        final List<GridType> gridTypes = <GridType>[
          GridType.square,
          GridType.hex,
        ];
        final List<MapShape> shapes = <MapShape>[
          MapShape.rectangle,
          MapShape.continent,
          MapShape.diamond,
          MapShape.ring,
          MapShape.islands,
        ];

        int verifiedTerritories = 0;

        for (int i = 0; i < 100; i++) {
          final SeededRandom rng = SeededRandom(5000 + i);
          final GridType grid = gridTypes[i % gridTypes.length];
          final MapShape shape = shapes[(i ~/ 2) % shapes.length];

          final GeneratedMap map = generateMap(
            12,
            rng,
            gridType: grid,
            shape: shape,
          );

          final TerritoryPathBuilder builder = TerritoryPathBuilder(
            territories: map.territories,
            gridType: grid,
          );

          for (final Territory t in map.territories) {
            if (t.cells.isEmpty) continue;
            final Offset centroid = builder.centroidOf(t.id);
            final Path path = builder.pathOf(t.id);

            // Centroid MUST lie strictly inside the territory polygon!
            expect(
              path.contains(centroid),
              isTrue,
              reason: 'Centroid $centroid of territory ${t.id} must be inside path on map #$i ($grid, $shape)',
            );
            verifiedTerritories++;
          }
        }

        expect(verifiedTerritories, greaterThan(1000));
      },
    );
  });
}
