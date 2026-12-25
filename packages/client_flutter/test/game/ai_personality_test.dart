import 'package:client_flutter/game/engine/ai_personality.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:flutter_test/flutter_test.dart';

class _MapPresetStorage implements PresetStorageAdapter {
  final Map<String, String> store = <String, String>{};

  @override
  String? getItem(String key) => store[key];

  @override
  void setItem(String key, String value) {
    store[key] = value;
  }

  @override
  void removeItem(String key) {
    store.remove(key);
  }
}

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
      diceCount: 5,
      cells: const <Point>[],
      center: const Point(0, 0),
      neighbors: <int>{1, 2},
    ),
    Territory(
      id: 1,
      ownerIndex: 0,
      diceCount: 3,
      cells: const <Point>[],
      center: const Point(1, 0),
      neighbors: <int>{0, 3},
    ),
    Territory(
      id: 2,
      ownerIndex: 1,
      diceCount: 2,
      cells: const <Point>[],
      center: const Point(0, 1),
      neighbors: <int>{0, 3},
    ),
    Territory(
      id: 3,
      ownerIndex: 1,
      diceCount: 6,
      cells: const <Point>[],
      center: const Point(1, 1),
      neighbors: <int>{1, 2},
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
  group('PERSONALITIES', () {
    test('defines all 6 personality types', () {
      expect(allPersonalityTypes, hasLength(6));
      expect(allPersonalityTypes, contains(AIPersonalityType.cautious));
      expect(allPersonalityTypes, contains(AIPersonalityType.balanced));
      expect(allPersonalityTypes, contains(AIPersonalityType.aggressive));
      expect(allPersonalityTypes, contains(AIPersonalityType.reckless));
      expect(allPersonalityTypes, contains(AIPersonalityType.expansionist));
      expect(allPersonalityTypes, contains(AIPersonalityType.turtle));
    });

    test('cautious requires advantage >= 2 and max 3 attacks', () {
      final AIPersonality p = personalities[AIPersonalityType.cautious]!;
      expect(p.minAdvantage, 2);
      expect(p.maxAttacksPerTurn, 3);
      expect(p.minWinProbability, 0.75);
    });

    test('balanced requires advantage >= 1 and unlimited attacks', () {
      final AIPersonality p = personalities[AIPersonalityType.balanced]!;
      expect(p.minAdvantage, 1);
      expect(p.maxAttacksPerTurn, double.infinity);
      expect(p.minWinProbability, 0.60);
    });

    test('aggressive requires advantage >= 0', () {
      final AIPersonality p = personalities[AIPersonalityType.aggressive]!;
      expect(p.minAdvantage, 0);
      expect(p.minWinProbability, 0.45);
    });

    test('reckless allows negative advantage', () {
      final AIPersonality p = personalities[AIPersonalityType.reckless]!;
      expect(p.minAdvantage, -1);
      expect(p.minWinProbability, 0.35);
    });

    test('expansionist has connectivity bonus', () {
      final AIPersonality p = personalities[AIPersonalityType.expansionist]!;
      expect(p.connectivityBonus, greaterThan(0));
      expect(p.expansionWeight, greaterThan(p.threatWeight));
    });

    test('turtle has highest min advantage and lowest attack cap', () {
      final AIPersonality p = personalities[AIPersonalityType.turtle]!;
      expect(p.minAdvantage, 3);
      expect(p.maxAttacksPerTurn, 2);
      expect(p.minWinProbability, 0.85);
    });

    test('each personality has a label, description, and distinct weights', () {
      for (final AIPersonalityType type in allPersonalityTypes) {
        final AIPersonality p = personalities[type]!;
        expect(p.label.isNotEmpty, isTrue);
        expect(p.description.isNotEmpty, isTrue);
        expect(p.expansionWeight, greaterThan(0));
        expect(p.threatWeight, greaterThan(0));
        expect(p.borderConsolidationWeight, greaterThan(0));
        expect(p.powerUpPriority, greaterThan(0));
      }
    });
  });

  group('filterMovesByPersonality', () {
    const List<AIMove> moves = <AIMove>[
      AIMove(attackerId: 0, defenderId: 2, advantage: 3),
      AIMove(attackerId: 1, defenderId: 3, advantage: 1),
      AIMove(attackerId: 2, defenderId: 0, advantage: 0),
      AIMove(attackerId: 3, defenderId: 1, advantage: -1),
    ];

    test('cautious filters to advantage >= 2', () {
      final List<AIMove> filtered = filterMovesByPersonality(
        moves,
        personalities[AIPersonalityType.cautious]!,
      );
      expect(filtered, hasLength(1));
      expect(filtered.first.advantage, 3);
    });

    test('balanced filters to advantage >= 1', () {
      final List<AIMove> filtered = filterMovesByPersonality(
        moves,
        personalities[AIPersonalityType.balanced]!,
      );
      expect(filtered, hasLength(2));
    });

    test('aggressive filters to advantage >= 0', () {
      final List<AIMove> filtered = filterMovesByPersonality(
        moves,
        personalities[AIPersonalityType.aggressive]!,
      );
      expect(filtered, hasLength(3));
    });

    test('reckless allows advantage >= -1 (all moves)', () {
      final List<AIMove> filtered = filterMovesByPersonality(
        moves,
        personalities[AIPersonalityType.reckless]!,
      );
      expect(filtered, hasLength(4));
    });

    test('turtle filters to advantage >= 3', () {
      final List<AIMove> filtered = filterMovesByPersonality(
        moves,
        personalities[AIPersonalityType.turtle]!,
      );
      expect(filtered, hasLength(1));
      expect(filtered.first.advantage, 3);
    });
  });

  group('scoreMove', () {
    test('base score equals dice advantage for non-expansionist', () {
      final GameState state = _createTestState();
      const AIMove move = AIMove(attackerId: 0, defenderId: 2, advantage: 3);
      final num score = scoreMove(
        move,
        personalities[AIPersonalityType.balanced]!,
        state,
      );
      expect(score, 3);
    });

    test('expansionist gets bonus for connecting territory groups', () {
      final Map<int, Set<int>> adjacency =
          buildAdjacencyMap(const <(int, int)>[
        (0, 1),
        (1, 2),
        (2, 3),
        (3, 4),
      ]);
      final List<Territory> territories = <Territory>[
        Territory(
          id: 0,
          ownerIndex: 0,
          diceCount: 5,
          cells: const <Point>[],
          center: const Point(0, 0),
          neighbors: <int>{1},
        ),
        Territory(
          id: 1,
          ownerIndex: 1,
          diceCount: 2,
          cells: const <Point>[],
          center: const Point(1, 0),
          neighbors: <int>{0, 2},
        ),
        Territory(
          id: 2,
          ownerIndex: 0,
          diceCount: 4,
          cells: const <Point>[],
          center: const Point(2, 0),
          neighbors: <int>{1, 3},
        ),
        Territory(
          id: 3,
          ownerIndex: 1,
          diceCount: 3,
          cells: const <Point>[],
          center: const Point(3, 0),
          neighbors: <int>{2, 4},
        ),
        Territory(
          id: 4,
          ownerIndex: 0,
          diceCount: 3,
          cells: const <Point>[],
          center: const Point(4, 0),
          neighbors: <int>{3},
        ),
      ];
      final List<Player> players = <Player>[
        Player.create(
          id: 0,
          name: 'Test',
          isHuman: false,
          color: 0x4a90d9,
          personality: AIPersonalityType.expansionist,
        ),
        Player.create(
          id: 1,
          name: 'Enemy',
          isHuman: false,
          color: 0xd94a4a,
          personality: AIPersonalityType.balanced,
        ),
      ];
      final GameState state = GameState.initial(
        territories: territories,
        players: players,
        adjacency: adjacency,
      );

      const AIMove connectingMove =
          AIMove(attackerId: 0, defenderId: 1, advantage: 3);
      final AIPersonality expansionist =
          personalities[AIPersonalityType.expansionist]!;
      final num score = scoreMove(connectingMove, expansionist, state);
      expect(score, 3 + expansionist.connectivityBonus);

      const AIMove secondConnectingMove =
          AIMove(attackerId: 2, defenderId: 3, advantage: 1);
      final num scoreNon = scoreMove(secondConnectingMove, expansionist, state);
      expect(scoreNon, 1 + expansionist.connectivityBonus);
    });
  });

  group('checkConnectivityGain', () {
    test('returns true when capture would connect groups', () {
      final Map<int, Set<int>> adjacency =
          buildAdjacencyMap(const <(int, int)>[(0, 1), (1, 2)]);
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
          ownerIndex: 1,
          diceCount: 2,
          cells: const <Point>[],
          center: const Point(1, 0),
          neighbors: <int>{0, 2},
        ),
        Territory(
          id: 2,
          ownerIndex: 0,
          diceCount: 3,
          cells: const <Point>[],
          center: const Point(2, 0),
          neighbors: <int>{1},
        ),
      ];
      final List<Player> players = <Player>[
        Player.create(id: 0, name: 'A', isHuman: false, color: 0x000000),
        Player.create(id: 1, name: 'B', isHuman: false, color: 0xffffff),
      ];
      final GameState state = GameState.initial(
        territories: territories,
        players: players,
        adjacency: adjacency,
      );

      expect(checkConnectivityGain(1, 0, state), isTrue);
    });

    test('returns false when capture does not connect groups', () {
      final Map<int, Set<int>> adjacency =
          buildAdjacencyMap(const <(int, int)>[(0, 1), (1, 2)]);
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
          diceCount: 3,
          cells: const <Point>[],
          center: const Point(1, 0),
          neighbors: <int>{0, 2},
        ),
        Territory(
          id: 2,
          ownerIndex: 1,
          diceCount: 2,
          cells: const <Point>[],
          center: const Point(2, 0),
          neighbors: <int>{1},
        ),
      ];
      final List<Player> players = <Player>[
        Player.create(id: 0, name: 'A', isHuman: false, color: 0x000000),
        Player.create(id: 1, name: 'B', isHuman: false, color: 0xffffff),
      ];
      final GameState state = GameState.initial(
        territories: territories,
        players: players,
        adjacency: adjacency,
      );

      expect(checkConnectivityGain(2, 0, state), isFalse);
    });
  });

  group('getRandomPersonality', () {
    test('returns a valid personality type', () {
      final SeededRandom rng = SeededRandom(42);
      for (int i = 0; i < 20; i++) {
        final AIPersonalityType p = getRandomPersonality(rng);
        expect(allPersonalityTypes, contains(p));
      }
    });

    test('produces different personalities with different seeds', () {
      final Set<AIPersonalityType> results = <AIPersonalityType>{};
      for (int seed = 1000; seed <= 100000; seed += 2000) {
        final SeededRandom rng = SeededRandom(seed);
        results.add(getRandomPersonality(rng));
      }
      expect(results.length, greaterThanOrEqualTo(3));
    });
  });

  group('customPresetToPersonality', () {
    test('converts a preset to an AIPersonality config', () {
      const CustomAIPreset preset = CustomAIPreset(
        name: 'Berserker',
        minAdvantage: -1,
        maxAttacksPerTurn: double.infinity,
        connectivityBonus: 0,
      );
      final AIPersonality personality = customPresetToPersonality(preset);
      expect(personality.label, 'Berserker');
      expect(personality.minAdvantage, -1);
      expect(personality.maxAttacksPerTurn, double.infinity);
      expect(personality.connectivityBonus, 0);
    });

    test('handles finite maxAttacksPerTurn', () {
      const CustomAIPreset preset = CustomAIPreset(
        name: 'Careful',
        minAdvantage: 3,
        maxAttacksPerTurn: 2,
        connectivityBonus: 1,
      );
      final AIPersonality personality = customPresetToPersonality(preset);
      expect(personality.maxAttacksPerTurn, 2);
      expect(personality.description, contains('max=2'));
    });

    test('shows ∞ in description for unlimited attacks', () {
      const CustomAIPreset preset = CustomAIPreset(
        name: 'All-out',
        minAdvantage: 0,
        maxAttacksPerTurn: double.infinity,
        connectivityBonus: 0,
      );
      final AIPersonality personality = customPresetToPersonality(preset);
      expect(personality.description, contains('∞'));
    });

    test('uses "Custom" as default label for empty name', () {
      const CustomAIPreset preset = CustomAIPreset(
        name: '',
        minAdvantage: 1,
        maxAttacksPerTurn: 5,
        connectivityBonus: 0,
      );
      final AIPersonality personality = customPresetToPersonality(preset);
      expect(personality.label, 'Custom');
    });
  });

  group('custom personality AI behavior', () {
    test('filters moves according to custom minAdvantage', () {
      const List<AIMove> moves = <AIMove>[
        AIMove(attackerId: 0, defenderId: 2, advantage: 3),
        AIMove(attackerId: 1, defenderId: 3, advantage: 0),
        AIMove(attackerId: 2, defenderId: 0, advantage: -1),
      ];
      final AIPersonality custom = customPresetToPersonality(
        const CustomAIPreset(
          name: 'Test',
          minAdvantage: 0,
          maxAttacksPerTurn: double.infinity,
          connectivityBonus: 0,
        ),
      );
      final List<AIMove> filtered = filterMovesByPersonality(moves, custom);
      expect(filtered, hasLength(2));
      expect(filtered.every((AIMove m) => m.advantage >= 0), isTrue);
    });

    test('scores moves with custom connectivityBonus', () {
      final Map<int, Set<int>> adjacency =
          buildAdjacencyMap(const <(int, int)>[(0, 1), (1, 2)]);
      final List<Territory> territories = <Territory>[
        Territory(
          id: 0,
          ownerIndex: 0,
          diceCount: 5,
          cells: const <Point>[],
          center: const Point(0, 0),
          neighbors: <int>{1},
        ),
        Territory(
          id: 1,
          ownerIndex: 1,
          diceCount: 2,
          cells: const <Point>[],
          center: const Point(1, 0),
          neighbors: <int>{0, 2},
        ),
        Territory(
          id: 2,
          ownerIndex: 0,
          diceCount: 4,
          cells: const <Point>[],
          center: const Point(2, 0),
          neighbors: <int>{1},
        ),
      ];
      final List<Player> players = <Player>[
        Player.create(
          id: 0,
          name: 'Test',
          isHuman: false,
          color: 0x000000,
          personality: AIPersonalityType.balanced,
        ),
        Player.create(
          id: 1,
          name: 'Enemy',
          isHuman: false,
          color: 0xffffff,
          personality: AIPersonalityType.balanced,
        ),
      ];
      final GameState state = GameState.initial(
        territories: territories,
        players: players,
        adjacency: adjacency,
      );

      final AIPersonality custom = customPresetToPersonality(
        const CustomAIPreset(
          name: 'Connector',
          minAdvantage: 0,
          maxAttacksPerTurn: double.infinity,
          connectivityBonus: 3,
        ),
      );
      const AIMove move = AIMove(attackerId: 0, defenderId: 1, advantage: 3);
      final num score = scoreMove(move, custom, state);
      expect(score, 3 + 3);
    });
  });

  group('Custom AI Preset storage', () {
    late _MapPresetStorage storage;

    setUp(() {
      storage = _MapPresetStorage();
      setStorageAdapter(storage);
    });

    test('saves and loads a preset', () {
      const CustomAIPreset preset = CustomAIPreset(
        name: 'Rusher',
        minAdvantage: -1,
        maxAttacksPerTurn: 8,
        connectivityBonus: 2,
      );
      saveCustomPreset(preset);
      final List<CustomAIPreset> loaded = loadCustomPresets();
      expect(loaded, hasLength(1));
      expect(loaded.first.name, 'Rusher');
      expect(loaded.first.minAdvantage, -1);
      expect(loaded.first.maxAttacksPerTurn, 8);
      expect(loaded.first.connectivityBonus, 2);
    });

    test('handles Infinity maxAttacksPerTurn through save/load cycle', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Unlimited',
          minAdvantage: 0,
          maxAttacksPerTurn: double.infinity,
          connectivityBonus: 0,
        ),
      );
      final List<CustomAIPreset> loaded = loadCustomPresets();
      expect(loaded.first.maxAttacksPerTurn, double.infinity);
    });

    test('overwrites preset with same name', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Test',
          minAdvantage: 0,
          maxAttacksPerTurn: 5,
          connectivityBonus: 0,
        ),
      );
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Test',
          minAdvantage: 2,
          maxAttacksPerTurn: 3,
          connectivityBonus: 1,
        ),
      );
      final List<CustomAIPreset> loaded = loadCustomPresets();
      expect(loaded, hasLength(1));
      expect(loaded.first.minAdvantage, 2);
      expect(loaded.first.maxAttacksPerTurn, 3);
    });

    test('deletes a preset by name', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: 'A',
          minAdvantage: 0,
          maxAttacksPerTurn: 5,
          connectivityBonus: 0,
        ),
      );
      saveCustomPreset(
        const CustomAIPreset(
          name: 'B',
          minAdvantage: 1,
          maxAttacksPerTurn: 3,
          connectivityBonus: 0,
        ),
      );
      deleteCustomPreset('A');
      final List<CustomAIPreset> loaded = loadCustomPresets();
      expect(loaded, hasLength(1));
      expect(loaded.first.name, 'B');
    });

    test('ignores preset with empty name', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: '',
          minAdvantage: 0,
          maxAttacksPerTurn: 5,
          connectivityBonus: 0,
        ),
      );
      expect(loadCustomPresets(), isEmpty);
    });

    test('ignores preset with whitespace-only name', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: '   ',
          minAdvantage: 0,
          maxAttacksPerTurn: 5,
          connectivityBonus: 0,
        ),
      );
      expect(loadCustomPresets(), isEmpty);
    });

    test('returns empty array when storage has no presets', () {
      expect(loadCustomPresets(), isEmpty);
    });

    test('returns empty array when storage has invalid JSON', () {
      storage.setItem('dicewars-custom-ai-presets', 'not-json');
      expect(loadCustomPresets(), isEmpty);
    });

    test('multiple presets can coexist', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Alpha',
          minAdvantage: -2,
          maxAttacksPerTurn: 10,
          connectivityBonus: 5,
        ),
      );
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Beta',
          minAdvantage: 3,
          maxAttacksPerTurn: 2,
          connectivityBonus: 0,
        ),
      );
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Gamma',
          minAdvantage: 1,
          maxAttacksPerTurn: double.infinity,
          connectivityBonus: 3,
        ),
      );
      final List<CustomAIPreset> loaded = loadCustomPresets();
      expect(loaded, hasLength(3));
      final List<String> names =
          loaded.map((CustomAIPreset p) => p.name).toList()..sort();
      expect(names, <String>['Alpha', 'Beta', 'Gamma']);
    });

    test('deleting non-existent preset is a no-op', () {
      saveCustomPreset(
        const CustomAIPreset(
          name: 'Exists',
          minAdvantage: 0,
          maxAttacksPerTurn: 5,
          connectivityBonus: 0,
        ),
      );
      deleteCustomPreset('NonExistent');
      expect(loadCustomPresets(), hasLength(1));
    });
  });
}
