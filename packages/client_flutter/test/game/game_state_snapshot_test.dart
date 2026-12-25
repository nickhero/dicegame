import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/game_state_snapshot.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _createTestState() {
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
      diceCount: 4,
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
      powerUp: PowerUpType.shield,
    ),
    Territory(
      id: 3,
      ownerIndex: 1,
      diceCount: 5,
      cells: const <Point>[],
      center: const Point(1, 1),
      neighbors: <int>{1, 2},
      powerUp: PowerUpType.charge,
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'Player 1', isHuman: true, color: 0xff0000),
    Player.create(id: 1, name: 'AI 1', isHuman: false, color: 0x0000ff),
  ];
  players[0].reserveDice = 3;
  players[1].reserveDice = 1;

  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
    powerUpsEnabled: true,
  );
}

void main() {
  group('createSnapshot', () {
    test('captures territory owner and dice', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      expect(snapshot.territories, hasLength(4));
      expect(
        snapshot.territories[0],
        const TerritorySnapshot(owner: 0, dice: 4, powerUp: null),
      );
      expect(
        snapshot.territories[1],
        const TerritorySnapshot(owner: 1, dice: 2, powerUp: null),
      );
    });

    test('captures territory power-ups', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      expect(snapshot.territories[2].powerUp, PowerUpType.shield);
      expect(snapshot.territories[3].powerUp, PowerUpType.charge);
    });

    test('captures player alive status and reserveDice', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      expect(snapshot.players, hasLength(2));
      expect(snapshot.players[0].isAlive, isTrue);
      expect(snapshot.players[0].reserveDice, 3);
      expect(snapshot.players[1].reserveDice, 1);
    });

    test('captures state indexes', () {
      final GameState state = _createTestState();
      state.currentPlayerIndex = 1;
      state.turnNumber = 5;
      state.selectedTerritoryId = 2;

      final StateSnapshot snapshot = createSnapshot(state);
      expect(snapshot.currentPlayerIndex, 1);
      expect(snapshot.turnNumber, 5);
      expect(snapshot.selectedTerritoryId, 2);
    });

    test('captures consecutiveDesperate', () {
      final GameState state = _createTestState();
      state.consecutiveDesperate[0] = 2;
      state.consecutiveDesperate[1] = 0;

      final StateSnapshot snapshot = createSnapshot(state);
      final Map<int, int> desperateMap = <int, int>{
        for (final (int k, int v) in snapshot.consecutiveDesperate) k: v,
      };
      expect(desperateMap[0], 2);
      expect(desperateMap[1], 0);
    });

    test('captures powerUpsEnabled', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);
      expect(snapshot.powerUpsEnabled, isTrue);
    });
  });

  group('restoreSnapshot', () {
    test('restores territory owners and dice', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      state.territories[0].owner = 1;
      state.territories[0].dice = 8;
      state.territories[1].owner = 0;

      restoreSnapshot(state, snapshot);

      expect(state.territories[0].owner, 0);
      expect(state.territories[0].dice, 4);
      expect(state.territories[1].owner, 1);
    });

    test('restores territory power-ups', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      state.territories[2].powerUp = null;
      state.territories[3].powerUp = null;

      restoreSnapshot(state, snapshot);

      expect(state.territories[2].powerUp, PowerUpType.shield);
      expect(state.territories[3].powerUp, PowerUpType.charge);
    });

    test('restores player alive status', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      state.players[1].isAlive = false;
      state.players[0].reserveDice = 0;

      restoreSnapshot(state, snapshot);

      expect(state.players[1].isAlive, isTrue);
      expect(state.players[0].reserveDice, 3);
    });

    test('round-trip: create → mutate → restore matches original', () {
      final GameState state = _createTestState();
      final StateSnapshot snapshot = createSnapshot(state);

      state.territories[0].owner = 1;
      state.territories[0].dice = 1;
      state.territories[1].dice = 8;
      state.territories[2].powerUp = null;
      state.players[0].isAlive = false;
      state.players[0].reserveDice = 0;
      state.players[1].reserveDice = 10;
      state.currentPlayerIndex = 1;
      state.turnNumber = 99;
      state.selectedTerritoryId = 3;
      state.consecutiveDesperate[0] = 5;
      state.powerUpsEnabled = false;

      restoreSnapshot(state, snapshot);

      expect(state.territories[0].owner, 0);
      expect(state.territories[0].dice, 4);
      expect(state.territories[1].dice, 2);
      expect(state.territories[2].powerUp, PowerUpType.shield);
      expect(state.players[0].isAlive, isTrue);
      expect(state.players[0].reserveDice, 3);
      expect(state.players[1].reserveDice, 1);
      expect(state.currentPlayerIndex, 0);
      expect(state.turnNumber, 1);
      expect(state.selectedTerritoryId, isNull);
      expect(state.consecutiveDesperate[0], 0);
      expect(state.powerUpsEnabled, isTrue);
    });

    test('does not modify adjacency or neighbors', () {
      final GameState state = _createTestState();
      final List<Set<int>> originalNeighbors = <Set<int>>[
        for (final Territory t in state.territories) Set<int>.of(t.neighbors),
      ];
      final StateSnapshot snapshot = createSnapshot(state);

      restoreSnapshot(state, snapshot);

      for (int i = 0; i < state.territories.length; i++) {
        expect(state.territories[i].neighbors, equals(originalNeighbors[i]));
      }
      expect(state.adjacency.length, 4);
    });

    test('captures and restores alliance state', () {
      final GameState state = _createTestState();
      state.allianceState = createAllianceState(2);
      formAlliance(state.allianceState!, 0, 1, 1, 5);
      state.allianceState!.reputation[0] = 75;
      state.allianceState!.betrayals['0-1'] = 1;
      state.allianceState!.proposals.add(
        const AllianceProposal(fromPlayer: 1, toPlayer: 0, duration: 3),
      );

      final StateSnapshot snapshot = createSnapshot(state);

      expect(snapshot.allianceState, isNotNull);
      expect(snapshot.allianceState!.alliances, hasLength(1));
      expect(snapshot.allianceState!.reputation[0], 75);
      expect(snapshot.allianceState!.betrayals['0-1'], 1);
      expect(snapshot.allianceState!.proposals, hasLength(1));
    });

    test('restores alliance state after breaking alliance', () {
      final GameState state = _createTestState();
      state.allianceState = createAllianceState(2);
      formAlliance(state.allianceState!, 0, 1, 1, 5);

      final StateSnapshot snapshot = createSnapshot(state);
      expect(areAllied(state.allianceState!, 0, 1), isTrue);

      breakAlliance(state.allianceState!, 0, 1);
      expect(areAllied(state.allianceState!, 0, 1), isFalse);
      expect(state.allianceState!.reputation[0], lessThan(50));
      expect(state.allianceState!.betrayals['0-1'], 1);

      restoreSnapshot(state, snapshot);
      expect(areAllied(state.allianceState!, 0, 1), isTrue);
      expect(state.allianceState!.reputation[0], 50);
      expect(state.allianceState!.betrayals['0-1'], isNull);
    });

    test('snapshot works when allianceState is null', () {
      final GameState state = _createTestState();
      state.allianceState = null;

      final StateSnapshot snapshot = createSnapshot(state);
      expect(snapshot.allianceState, isNull);

      restoreSnapshot(state, snapshot);
      expect(state.allianceState, isNull);
    });

    test('snapshot is a deep clone — mutating state does not affect snapshot', () {
      final GameState state = _createTestState();
      state.allianceState = createAllianceState(2);
      formAlliance(state.allianceState!, 0, 1, 1, 5);

      final StateSnapshot snapshot = createSnapshot(state);

      state.allianceState!.alliances[0].duration = 99;
      state.allianceState!.reputation[0] = 0;

      expect(snapshot.allianceState!.alliances[0].duration, 5);
      expect(snapshot.allianceState!.reputation[0], 50);
    });
  });

  group('SnapshotStack', () {
    test('supports multi-step push, restore, and clear', () {
      final GameState state = _createTestState();
      final SnapshotStack stack = SnapshotStack();

      expect(stack.canUndo, isFalse);
      expect(stack.restore(state), isFalse);

      stack.push(state);
      expect(stack.canUndo, isTrue);
      expect(stack.length, 1);

      state.territories[0].dice = 1;
      stack.push(state);
      expect(stack.length, 2);

      state.territories[0].owner = 1;
      expect(stack.restore(state), isTrue);
      expect(state.territories[0].owner, 0);
      expect(state.territories[0].dice, 1);

      expect(stack.restore(state), isTrue);
      expect(state.territories[0].dice, 4);
      expect(stack.canUndo, isFalse);

      stack.push(state);
      stack.clear();
      expect(stack.canUndo, isFalse);
    });
  });
}
