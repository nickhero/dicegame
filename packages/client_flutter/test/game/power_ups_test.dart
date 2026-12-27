import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/game/engine/power_ups.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:flutter_test/flutter_test.dart';

GameState _makeTestState() {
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
      diceCount: 3,
      cells: const <Point>[],
      center: const Point(1, 0),
      neighbors: <int>{0, 2},
    ),
    Territory(
      id: 2,
      ownerIndex: 0,
      diceCount: 2,
      cells: const <Point>[],
      center: const Point(2, 0),
      neighbors: <int>{0, 1},
    ),
    Territory(
      id: 3,
      ownerIndex: 1,
      diceCount: 5,
      cells: const <Point>[],
      center: const Point(3, 0),
      neighbors: <int>{},
    ),
    Territory(
      id: 4,
      ownerIndex: 0,
      diceCount: 6,
      cells: const <Point>[],
      center: const Point(4, 0),
      neighbors: <int>{},
    ),
  ];

  final List<Player> players = <Player>[
    Player.create(id: 0, name: 'P0', isHuman: true, color: 0x4a90d9),
    Player.create(id: 1, name: 'P1', isHuman: false, color: 0xd94a4a),
  ];

  final Map<int, Set<int>> adjacency = <int, Set<int>>{
    for (final Territory t in territories) t.id: Set<int>.of(t.neighbors),
  };

  return GameState.initial(
    territories: territories,
    players: players,
    adjacency: adjacency,
    powerUpsEnabled: true,
  );
}

void main() {
  group('PowerUps - Shield', () {
    test('adds +3 to defender total', () {
      final SeededRandom rng = SeededRandom(42);
      final Territory attackerTerritory = Territory(
        id: 0,
        ownerIndex: 0,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(0, 0),
        neighbors: <int>{1},
      );
      final Territory defenderTerritory = Territory(
        id: 1,
        ownerIndex: 1,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(1, 0),
        neighbors: <int>{0},
        powerUp: PowerUpType.shield,
      );
      final BattleResult result = resolveBattle(
        3,
        3,
        rng,
        attackerTerritory: attackerTerritory,
        defenderTerritory: defenderTerritory,
      );
      final int rawDefenderTotal =
          result.defenderRolls.fold<int>(0, (int a, int b) => a + b);
      expect(result.defenderTotal, rawDefenderTotal + 3);
    });

    test('is consumed after use', () {
      final SeededRandom rng = SeededRandom(42);
      final Territory defenderTerritory = Territory(
        id: 1,
        ownerIndex: 1,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(1, 0),
        neighbors: <int>{0},
        powerUp: PowerUpType.shield,
      );
      resolveBattle(3, 3, rng, defenderTerritory: defenderTerritory);
      expect(defenderTerritory.powerUp, isNull);
    });
  });

  group('PowerUps - Charge', () {
    test('rolls extra dice for attacker', () {
      final SeededRandom rng = SeededRandom(42);
      final Territory attackerTerritory = Territory(
        id: 0,
        ownerIndex: 0,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(0, 0),
        neighbors: <int>{1},
        powerUp: PowerUpType.charge,
      );
      final Territory defenderTerritory = Territory(
        id: 1,
        ownerIndex: 1,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(1, 0),
        neighbors: <int>{0},
      );
      final BattleResult result = resolveBattle(
        3,
        3,
        rng,
        attackerTerritory: attackerTerritory,
        defenderTerritory: defenderTerritory,
      );
      expect(result.attackerRolls.length, 5);
      expect(
        result.attackerTotal,
        result.attackerRolls.fold<int>(0, (int a, int b) => a + b),
      );
    });

    test('is consumed after use', () {
      final SeededRandom rng = SeededRandom(42);
      final Territory attackerTerritory = Territory(
        id: 0,
        ownerIndex: 0,
        diceCount: 3,
        cells: const <Point>[],
        center: const Point(0, 0),
        neighbors: <int>{1},
        powerUp: PowerUpType.charge,
      );
      resolveBattle(3, 3, rng, attackerTerritory: attackerTerritory);
      expect(attackerTerritory.powerUp, isNull);
    });
  });

  group('PowerUps - Fortify', () {
    test('moves dice correctly between adjacent owned territories', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      final bool result = useFortify(0, 2, 2, state);
      expect(result, isTrue);
      expect(state.territories[0].dice, 2);
      expect(state.territories[2].dice, 4);
    });

    test('consumes the power-up', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      useFortify(0, 2, 1, state);
      expect(state.territories[0].powerUp, isNull);
    });

    test('fails if territory does not have fortify power-up', () {
      final GameState state = _makeTestState();
      expect(useFortify(0, 2, 1, state), isFalse);
    });

    test('fails if destination is not owned by same player', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      expect(useFortify(0, 1, 1, state), isFalse);
    });

    test('fails if territories are not adjacent', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      state.territories[4].owner = 0;
      expect(useFortify(0, 4, 1, state), isFalse);
    });

    test('fails if moving more than 3 dice', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      state.territories[0].dice = 6;
      expect(useFortify(0, 2, 4, state), isFalse);
    });

    test('fails if source would drop below 1 die', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.fortify;
      state.territories[0].dice = 2;
      expect(useFortify(0, 2, 2, state), isFalse);
    });
  });

  group('PowerUps - Reinforce', () {
    test('adds 2 dice to territory', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.reinforce;
      state.territories[0].dice = 3;
      final bool result = useReinforce(0, state);
      expect(result, isTrue);
      expect(state.territories[0].dice, 5);
    });

    test('consumes the power-up', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.reinforce;
      state.territories[0].dice = 3;
      useReinforce(0, state);
      expect(state.territories[0].powerUp, isNull);
    });

    test('respects MAX_DICE_PER_TERRITORY', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.reinforce;
      state.territories[0].dice = 7;
      final bool result = useReinforce(0, state);
      expect(result, isTrue);
      expect(state.territories[0].dice, 8);
    });

    test('fails if territory is already at max dice', () {
      final GameState state = _makeTestState();
      state.territories[0].powerUp = PowerUpType.reinforce;
      state.territories[0].dice = 8;
      expect(useReinforce(0, state), isFalse);
    });

    test('fails if territory does not have reinforce power-up', () {
      final GameState state = _makeTestState();
      expect(useReinforce(0, state), isFalse);
    });
  });

  group('PowerUps - Spawn', () {
    test('spawns a power-up on a valid territory', () {
      final GameState state = _makeTestState();
      final SeededRandom rng = SeededRandom(42);
      spawnPowerUp(state, rng);
      final List<Territory> withPowerUp = state.territories
          .where((Territory t) => t.powerUp != null)
          .toList();
      expect(withPowerUp.length, 1);
    });

    test('does not spawn if power-ups are disabled', () {
      final GameState state = _makeTestState();
      state.powerUpsEnabled = false;
      final SeededRandom rng = SeededRandom(42);
      spawnPowerUps(state, rng);
      final List<Territory> withPowerUp = state.territories
          .where((Territory t) => t.powerUp != null)
          .toList();
      expect(withPowerUp, isEmpty);
    });

    test('respects maximum of 4 power-ups on the map', () {
      final GameState state = _makeTestState();
      final SeededRandom rng = SeededRandom(42);
      state.territories[0].powerUp = PowerUpType.shield;
      state.territories[1].powerUp = PowerUpType.charge;
      state.territories[2].powerUp = PowerUpType.fortify;
      state.territories[3].powerUp = PowerUpType.reinforce;

      spawnPowerUp(state, rng);
      final List<Territory> withPowerUp = state.territories
          .where((Territory t) => t.powerUp != null)
          .toList();
      expect(withPowerUp.length, 4);
    });

    test('does not place on a territory that already has a power-up', () {
      final GameState state = _makeTestState();
      final SeededRandom rng = SeededRandom(42);
      state.territories[0].powerUp = PowerUpType.shield;
      state.territories[1].powerUp = PowerUpType.charge;
      state.territories[2].powerUp = PowerUpType.fortify;

      spawnPowerUp(state, rng);
      expect(state.territories[0].powerUp, PowerUpType.shield);
      expect(state.territories[1].powerUp, PowerUpType.charge);
      expect(state.territories[2].powerUp, PowerUpType.fortify);
      final List<PowerUpType?> newPowerUps = <PowerUpType?>[
        state.territories[3].powerUp,
        state.territories[4].powerUp,
      ];
      expect(newPowerUps.whereType<PowerUpType>().length, 1);
    });

    test('assigns a valid power-up type', () {
      final GameState state = _makeTestState();
      final SeededRandom rng = SeededRandom(42);
      spawnPowerUp(state, rng);
      final Territory t = state.territories
          .firstWhere((Territory t) => t.powerUp != null);
      expect(allPowerUpTypes, contains(t.powerUp));
      expect(powerUps[t.powerUp]!.label.isNotEmpty, isTrue);
    });
  });
}
