import 'dart:math' as math;

import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/grid_system.dart';
import 'package:client_flutter/game/engine/map_shapes.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/cell.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';

/// Result of procedural map generation.
class GeneratedMap {
  const GeneratedMap({
    required this.territories,
    required this.adjacency,
  });

  final List<Territory> territories;
  final Map<int, Set<int>> adjacency;
}

class _GridCellState {
  _GridCellState({
    required this.col,
    required this.row,
    required this.territory,
  });

  final int col;
  final int row;
  int territory;
}

class _QueueItem {
  const _QueueItem({
    required this.col,
    required this.row,
    required this.territory,
  });

  final int col;
  final int row;
  final int territory;
}

/// Converts hex grid `(col, row)` to pixel center, matching TypeScript `hexCellToPixel`.
Point hexCellToPixel(int col, int row) => HexGrid.cellToPixel(col, row);

/// Generates a territory map using multi-source BFS region growing.
///
/// Mirrors `generateMap` in `packages/shared/src/game/MapGenerator.ts`.
GeneratedMap generateMap(
  int territoryCount,
  SeededRandom rng, {
  GridType gridType = GridType.square,
  MapShape shape = MapShape.rectangle,
}) {
  final List<List<bool>> mask = getShapeMask(shape, gridCols, gridRows);

  // 1. Create grid
  final List<List<_GridCellState>> grid = List<List<_GridCellState>>.generate(
    gridRows,
    (int r) => List<_GridCellState>.generate(
      gridCols,
      (int c) => _GridCellState(
        col: c,
        row: r,
        territory: mask[r][c] ? -1 : -2,
      ),
    ),
  );

  // 2. Seed territory centers — spread them out
  final List<(int, int)> seeds = <(int, int)>[];
  final int minDist = math.max(
    2,
    math.sqrt((gridCols * gridRows) / territoryCount).floor() - 1,
  );

  int attempts = 0;
  while (seeds.length < territoryCount && attempts < 5000) {
    final int c = rng.nextInt(1, gridCols - 2);
    final int r = rng.nextInt(1, gridRows - 2);
    attempts++;

    if (!mask[r][c]) continue;

    final bool tooClose = seeds.any(
      ((int, int) s) => (s.$1 - c).abs() + (s.$2 - r).abs() < minDist,
    );
    if (tooClose) continue;

    seeds.add((c, r));
    grid[r][c].territory = seeds.length - 1;
  }

  final int actualCount = seeds.length;

  // 3. Region growing — BFS from all seeds simultaneously
  final List<_QueueItem> queue = <_QueueItem>[
    for (int i = 0; i < seeds.length; i++)
      _QueueItem(
        col: seeds[i].$1,
        row: seeds[i].$2,
        territory: i,
      ),
  ];
  rng.shuffle(queue);

  int head = 0;
  while (head < queue.length) {
    final _QueueItem item = queue[head++];
    final int col = item.col;
    final int row = item.row;
    final int territory = item.territory;

    for (final (int dc, int dr) in GridSystem.directionsFor(gridType, col)) {
      final int nc = col + dc;
      final int nr = row + dr;
      if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) continue;
      if (!mask[nr][nc]) continue;
      if (grid[nr][nc].territory != -1) continue;

      grid[nr][nc].territory = territory;
      queue.add(_QueueItem(col: nc, row: nr, territory: territory));
    }
  }

  // 4. Build territories from grid
  final List<List<Point>> territoryCells = List<List<Point>>.generate(
    actualCount,
    (_) => <Point>[],
  );
  final List<List<Cell>> territoryGridCells = List<List<Cell>>.generate(
    actualCount,
    (_) => <Cell>[],
  );

  for (int r = 0; r < gridRows; r++) {
    for (int c = 0; c < gridCols; c++) {
      final int tid = grid[r][c].territory;
      if (tid >= 0) {
        territoryCells[tid].add(Point(c.toDouble(), r.toDouble()));
        final Point px = GridSystem.cellToPixel(gridType, c, r);
        territoryGridCells[tid].add(
          Cell(q: c, r: r, x: px.x, y: px.y, territoryId: tid),
        );
      }
    }
  }

  // 5. Build adjacency
  final Map<int, Set<int>> adjacency = <int, Set<int>>{
    for (int i = 0; i < actualCount; i++) i: <int>{},
  };

  for (int r = 0; r < gridRows; r++) {
    for (int c = 0; c < gridCols; c++) {
      final int tid = grid[r][c].territory;
      if (tid < 0) continue;
      for (final (int dc, int dr) in GridSystem.directionsFor(gridType, c)) {
        final int nc = c + dc;
        final int nr = r + dr;
        if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) continue;
        final int nid = grid[nr][nc].territory;
        if (nid >= 0 && nid != tid) {
          adjacency[tid]!.add(nid);
        }
      }
    }
  }

  // 6. Compute centers and build Territory objects
  final List<Territory> territories = List<Territory>.generate(
    actualCount,
    (int id) {
      final List<Point> cells = territoryCells[id];
      final Point center;
      if (gridType == GridType.hex) {
        double totalX = 0.0;
        double totalY = 0.0;
        for (final Point p in cells) {
          final Point px = hexCellToPixel(p.x.round(), p.y.round());
          totalX += px.x;
          totalY += px.y;
        }
        center = Point(totalX / cells.length, totalY / cells.length);
      } else {
        double sumX = 0.0;
        double sumY = 0.0;
        for (final Point p in cells) {
          sumX += p.x;
          sumY += p.y;
        }
        final double cx = sumX / cells.length;
        final double cy = sumY / cells.length;
        center = Point(
          mapOffsetX + cx * cellSize + cellSize / 2.0,
          mapOffsetY + cy * cellSize + cellSize / 2.0,
        );
      }

      return Territory(
        id: id,
        cells: cells,
        gridCells: territoryGridCells[id],
        center: center,
        neighbors: adjacency[id],
        ownerIndex: -1,
        diceCount: 1,
        gridType: gridType,
      );
    },
  );

  return GeneratedMap(territories: territories, adjacency: adjacency);
}

/// Assigns territories evenly to players and distributes initial dice (2–4 per territory).
///
/// Mirrors `assignTerritories` in `packages/shared/src/game/MapGenerator.ts`.
void assignTerritories(
  List<Territory> territories,
  int playerCount,
  SeededRandom rng,
) {
  final List<int> indices = List<int>.generate(territories.length, (int i) => i);
  rng.shuffle(indices);

  for (int i = 0; i < indices.length; i++) {
    territories[indices[i]].ownerIndex = i % playerCount;
  }

  for (final Territory t in territories) {
    t.diceCount = rng.nextInt(2, 4);
  }
}

/// Assigns territories round-robin and distributes exactly `3 * ownedCount` dice per player.
void assignTerritoriesBalanced(
  List<Territory> territories,
  int playerCount,
  SeededRandom rng,
) {
  final List<int> indices = List<int>.generate(territories.length, (int i) => i);
  rng.shuffle(indices);

  for (int i = 0; i < indices.length; i++) {
    territories[indices[i]].ownerIndex = i % playerCount;
    territories[indices[i]].diceCount = 1;
  }

  for (int player = 0; player < playerCount; player++) {
    final List<Territory> owned = <Territory>[
      for (final Territory t in territories)
        if (t.ownerIndex == player) t,
    ];
    if (owned.isEmpty) continue;
    int remaining = owned.length * 2; // 1 already placed + 2 * N = 3 * N total
    while (remaining > 0) {
      final List<Territory> candidates = <Territory>[
        for (final Territory t in owned)
          if (t.diceCount < maxDicePerTerritory) t,
      ];
      if (candidates.isEmpty) break;
      final Territory chosen = rng.pick(candidates);
      chosen.diceCount++;
      remaining--;
    }
  }
}

/// Object-oriented facade for map generation.
abstract final class MapGenerator {
  static GeneratedMap generate(
    int territoryCount,
    SeededRandom rng, {
    GridType gridType = GridType.square,
    MapShape shape = MapShape.rectangle,
  }) =>
      generateMap(
        territoryCount,
        rng,
        gridType: gridType,
        shape: shape,
      );

  static void assign(
    List<Territory> territories,
    int playerCount,
    SeededRandom rng,
  ) =>
      assignTerritories(territories, playerCount, rng);

  static void assignBalanced(
    List<Territory> territories,
    int playerCount,
    SeededRandom rng,
  ) =>
      assignTerritoriesBalanced(territories, playerCount, rng);
}
