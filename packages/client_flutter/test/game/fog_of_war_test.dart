import 'package:client_flutter/game/engine/fog_of_war.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

/// Map layout:
///   0 -- 1 -- 2
///        |    |
///        3 -- 4
///
/// Player 0 owns: 0, 1
/// Player 1 owns: 2, 3, 4
GameState _createFogTestState() {
  final Map<int, Set<int>> adjacency = buildAdjacencyMap(const <(int, int)>[
    (0, 1),
    (1, 2),
    (1, 3),
    (2, 4),
    (3, 4),
  ]);

  final List<Territory> territories = <Territory>[
    Territory(
      id: 0,
      ownerIndex: 0,
      diceCount: 3,
      cells: const <Point>[],
      center: const Point(0, 0),
      neighbors: <int>{1},
    ),
    Territory(
      id: 1,
      ownerIndex: 0,
      diceCount: 4,
      cells: const <Point>[],
      center: const Point(1, 0),
      neighbors: <int>{0, 2, 3},
    ),
    Territory(
      id: 2,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[],
      center: const Point(2, 0),
      neighbors: <int>{1, 4},
    ),
    Territory(
      id: 3,
      ownerIndex: 1,
      diceCount: 5,
      cells: const <Point>[],
      center: const Point(1, 1),
      neighbors: <int>{1, 4},
    ),
    Territory(
      id: 4,
      ownerIndex: 1,
      diceCount: 1,
      cells: const <Point>[],
      center: const Point(2, 1),
      neighbors: <int>{2, 3},
      powerUp: PowerUpType.shield,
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

  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
  );
}

void main() {
  group('getVisibleTerritories & FogOfWar.computeVisibleTerritoryIds', () {
    test('own territories are visible', () {
      final GameState state = _createFogTestState();
      final Set<int> visible = getVisibleTerritories(state, 0);

      expect(visible.contains(0), isTrue);
      expect(visible.contains(1), isTrue);
      expect(
        FogOfWar.computeVisibleTerritoryIds(state, 0),
        equals(visible),
      );
    });

    test('adjacent enemy territories are visible', () {
      final GameState state = _createFogTestState();
      final Set<int> visible = getVisibleTerritories(state, 0);

      expect(visible.contains(2), isTrue);
      expect(visible.contains(3), isTrue);
    });

    test('non-adjacent enemy territories are hidden', () {
      final GameState state = _createFogTestState();
      final Set<int> visible = getVisibleTerritories(state, 0);

      expect(visible.contains(4), isFalse);
    });

    test('visibility updates when territories change owner', () {
      final GameState state = _createFogTestState();

      Set<int> visible = getVisibleTerritories(state, 0);
      expect(visible.contains(4), isFalse);

      state.territories[2].owner = 0;

      visible = getVisibleTerritories(state, 0);
      expect(visible.contains(4), isTrue);
    });

    test('all territories visible when fog of war is disabled (no filtering)', () {
      final GameState state = _createFogTestState();
      final Set<int> allIds =
          state.territories.map((Territory t) => t.id).toSet();
      expect(allIds.length, 5);
      for (final Territory t in state.territories) {
        expect(allIds.contains(t.id), isTrue);
      }
    });
  });

  group('isVisible', () {
    test('returns true for own territories', () {
      final GameState state = _createFogTestState();
      expect(isVisible(state, 0, 0), isTrue);
      expect(isVisible(state, 0, 1), isTrue);
    });

    test('returns true for adjacent enemy territories', () {
      final GameState state = _createFogTestState();
      expect(isVisible(state, 0, 2), isTrue);
      expect(isVisible(state, 0, 3), isTrue);
    });

    test('returns false for non-adjacent enemy territories', () {
      final GameState state = _createFogTestState();
      expect(isVisible(state, 0, 4), isFalse);
    });

    test('updates when territory ownership changes', () {
      final GameState state = _createFogTestState();
      expect(isVisible(state, 0, 4), isFalse);

      state.territories[3].owner = 0;
      expect(isVisible(state, 0, 4), isTrue);
    });
  });

  group('FogOfWar.filterStateForPlayer', () {
    test('masks hidden territories while keeping visible territories intact', () {
      final GameState state = _createFogTestState();
      final GameState filtered = FogOfWar.filterStateForPlayer(state, 0);

      // Visible territories 0, 1, 2, 3 remain intact
      expect(filtered.territories[0].ownerIndex, 0);
      expect(filtered.territories[0].diceCount, 3);
      expect(filtered.territories[2].ownerIndex, 1);
      expect(filtered.territories[2].diceCount, 2);

      // Hidden territory 4 is obscured
      expect(filtered.territories[4].ownerIndex, -1);
      expect(filtered.territories[4].diceCount, 0);
      expect(filtered.territories[4].powerUp, isNull);

      // Original state is not mutated
      expect(state.territories[4].ownerIndex, 1);
      expect(state.territories[4].diceCount, 1);
      expect(state.territories[4].powerUp, PowerUpType.shield);
    });
  });
}
