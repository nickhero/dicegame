import 'dart:math' as math;

import 'package:client_flutter/game/models/territory.dart';

/// Finds all connected components among [nodes] given [adjacency].
///
/// Mirrors `findConnectedComponents` in `packages/shared/src/utils/graph.ts`.
List<List<int>> findConnectedComponents(
  List<int> nodes,
  Map<int, Set<int>> adjacency,
) {
  final Set<int> nodeSet = nodes.toSet();
  final Set<int> visited = <int>{};
  final List<List<int>> components = <List<int>>[];

  for (final int node in nodes) {
    if (visited.contains(node)) continue;
    final List<int> component = <int>[];
    final List<int> stack = <int>[node];

    while (stack.isNotEmpty) {
      final int current = stack.removeLast();
      if (visited.contains(current)) continue;
      visited.add(current);
      component.add(current);

      final Set<int>? neighbors = adjacency[current];
      if (neighbors != null) {
        for (final int neighbor in neighbors) {
          if (!visited.contains(neighbor) && nodeSet.contains(neighbor)) {
            stack.add(neighbor);
          }
        }
      }
    }
    components.add(component);
  }

  return components;
}

/// Returns the size of the largest connected component among [nodes].
///
/// Mirrors `largestContiguousGroup` in `packages/shared/src/utils/graph.ts`.
int largestContiguousGroup(
  List<int> nodes,
  Map<int, Set<int>> adjacency,
) {
  if (nodes.isEmpty) return 0;
  final List<List<int>> components = findConnectedComponents(nodes, adjacency);
  int maxSize = 0;
  for (final List<int> component in components) {
    maxSize = math.max(maxSize, component.length);
  }
  return maxSize;
}

/// Checks whether nodes [a] and [b] share an edge in [adjacency].
bool areAdjacent(int a, int b, Map<int, Set<int>> adjacency) {
  return adjacency[a]?.contains(b) ?? false;
}

/// Builds a bidirectional adjacency map from a list of undirected [edges].
Map<int, Set<int>> buildAdjacencyMap(List<(int, int)> edges) {
  final Map<int, Set<int>> map = <int, Set<int>>{};
  for (final (int a, int b) in edges) {
    map.putIfAbsent(a, () => <int>{}).add(b);
    map.putIfAbsent(b, () => <int>{}).add(a);
  }
  return map;
}

/// High-level territory graph utilities for connectivity and LCC calculations.
abstract final class GraphUtils {
  /// Builds an adjacency map directly from a list of [territories].
  static Map<int, Set<int>> adjacencyFromTerritories(
    List<Territory> territories,
  ) {
    return <int, Set<int>>{
      for (final Territory t in territories) t.id: Set<int>.of(t.neighbors),
    };
  }

  /// Computes all disjoint connected clusters of territory IDs owned by [playerIndex].
  static List<List<int>> findConnectedComponents(
    List<Territory> territories,
    int playerIndex,
  ) {
    final List<int> ownedNodes = <int>[
      for (final Territory t in territories)
        if (t.ownerIndex == playerIndex) t.id,
    ];
    final Map<int, Set<int>> adj = adjacencyFromTerritories(territories);
    return _findComponents(ownedNodes, adj);
  }

  /// Returns the maximum size of a connected territory component owned by [playerIndex].
  static int findLargestConnectedComponent(
    List<Territory> territories,
    int playerIndex,
  ) {
    final List<int> ownedNodes = <int>[
      for (final Territory t in territories)
        if (t.ownerIndex == playerIndex) t.id,
    ];
    if (ownedNodes.isEmpty) return 0;
    final Map<int, Set<int>> adj = adjacencyFromTerritories(territories);
    return largestContiguousGroup(ownedNodes, adj);
  }

  /// Validates that the entire [territories] board forms a single connected graph.
  static bool isGraphConnected(List<Territory> territories) {
    if (territories.isEmpty) return true;
    final List<int> allIds = <int>[
      for (final Territory t in territories) t.id,
    ];
    final Map<int, Set<int>> adj = adjacencyFromTerritories(territories);
    final List<List<int>> components = _findComponents(allIds, adj);
    return components.length == 1 &&
        components.first.length == territories.length;
  }
}

List<List<int>> _findComponents(
  List<int> nodes,
  Map<int, Set<int>> adjacency,
) =>
    findConnectedComponents(nodes, adjacency);
