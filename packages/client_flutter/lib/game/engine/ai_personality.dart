import 'dart:convert';

import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';

export 'package:client_flutter/game/models/enums.dart' show AIPersonalityType;

typedef PersonalityType = AIPersonalityType;

/// Represents a candidate attack move evaluated by the AI.
class AIMove {
  const AIMove({
    required this.attackerId,
    required this.defenderId,
    required this.advantage,
    this.winProbability = 0.5,
    this.score = 0.0,
  });

  final int attackerId;
  final int defenderId;
  final int advantage;
  final double winProbability;
  final double score;

  int get fromId => attackerId;
  int get toId => defenderId;

  AIMove copyWith({
    int? attackerId,
    int? defenderId,
    int? advantage,
    double? winProbability,
    double? score,
  }) {
    return AIMove(
      attackerId: attackerId ?? this.attackerId,
      defenderId: defenderId ?? this.defenderId,
      advantage: advantage ?? this.advantage,
      winProbability: winProbability ?? this.winProbability,
      score: score ?? this.score,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AIMove &&
        other.attackerId == attackerId &&
        other.defenderId == defenderId &&
        other.advantage == advantage;
  }

  @override
  int get hashCode => Object.hash(attackerId, defenderId, advantage);

  @override
  String toString() =>
      'AIMove(attackerId: $attackerId, defenderId: $defenderId, advantage: $advantage)';
}

/// Configuration and heuristic weights for an AI personality profile.
class AIPersonality {
  const AIPersonality({
    required this.type,
    required this.label,
    required this.minAdvantage,
    required this.maxAttacksPerTurn,
    required this.connectivityBonus,
    required this.description,
    this.minWinProbability = 0.5,
    this.expansionWeight = 1.0,
    this.threatWeight = 1.0,
    this.borderConsolidationWeight = 1.0,
    this.powerUpPriority = 1.0,
  });

  final AIPersonalityType type;
  final String label;

  /// Minimum dice advantage to consider attacking.
  final int minAdvantage;

  /// Cap on attacks per turn (`double.infinity` = no cap).
  final num maxAttacksPerTurn;

  /// Extra score for moves that connect disconnected territory groups.
  final num connectivityBonus;

  final String description;

  /// Heuristic win probability threshold below which attacks are rejected.
  final double minWinProbability;

  /// Value multiplier for increasing connected territory count.
  final double expansionWeight;

  /// Multiplier for eliminating strong opponent borders.
  final double threatWeight;

  /// Bonus weight for reducing exposed border count.
  final double borderConsolidationWeight;

  /// Priority weight for capturing territories holding power-ups.
  final double powerUpPriority;

  static AIPersonality forType(AIPersonalityType type) =>
      personalities[type] ?? personalities[AIPersonalityType.balanced]!;
}

/// All 6 standard AI personality configurations matching `@dicewars/shared`.
const Map<AIPersonalityType, AIPersonality> personalities =
    <AIPersonalityType, AIPersonality>{
  AIPersonalityType.cautious: AIPersonality(
    type: AIPersonalityType.cautious,
    label: 'Cautious',
    minAdvantage: 2,
    maxAttacksPerTurn: 3,
    connectivityBonus: 0,
    description: 'Only attacks when very safe. Builds up slowly.',
    minWinProbability: 0.75,
    expansionWeight: 1.0,
    threatWeight: 0.8,
    borderConsolidationWeight: 1.5,
    powerUpPriority: 1.0,
  ),
  AIPersonalityType.balanced: AIPersonality(
    type: AIPersonalityType.balanced,
    label: 'Balanced',
    minAdvantage: 1,
    maxAttacksPerTurn: double.infinity,
    connectivityBonus: 0,
    description: 'Attacks favorable targets. Standard strategy.',
    minWinProbability: 0.60,
    expansionWeight: 1.2,
    threatWeight: 1.0,
    borderConsolidationWeight: 1.0,
    powerUpPriority: 1.2,
  ),
  AIPersonalityType.aggressive: AIPersonality(
    type: AIPersonalityType.aggressive,
    label: 'Aggressive',
    minAdvantage: 0,
    maxAttacksPerTurn: double.infinity,
    connectivityBonus: 0,
    description: 'Attacks even at equal odds. Expands fast, dies fast.',
    minWinProbability: 0.45,
    expansionWeight: 1.5,
    threatWeight: 1.6,
    borderConsolidationWeight: 0.5,
    powerUpPriority: 1.3,
  ),
  AIPersonalityType.reckless: AIPersonality(
    type: AIPersonalityType.reckless,
    label: 'Reckless',
    minAdvantage: -1,
    maxAttacksPerTurn: double.infinity,
    connectivityBonus: 0,
    description: 'Yolo attacks, even at disadvantage. Chaotic wildcard.',
    minWinProbability: 0.35,
    expansionWeight: 1.8,
    threatWeight: 1.8,
    borderConsolidationWeight: 0.2,
    powerUpPriority: 1.5,
  ),
  AIPersonalityType.expansionist: AIPersonality(
    type: AIPersonalityType.expansionist,
    label: 'Expansionist',
    minAdvantage: 1,
    maxAttacksPerTurn: double.infinity,
    connectivityBonus: 5,
    description:
        'Prioritizes connecting territory groups over raw advantage.',
    minWinProbability: 0.55,
    expansionWeight: 2.5,
    threatWeight: 1.0,
    borderConsolidationWeight: 1.2,
    powerUpPriority: 1.2,
  ),
  AIPersonalityType.turtle: AIPersonality(
    type: AIPersonalityType.turtle,
    label: 'Turtle',
    minAdvantage: 3,
    maxAttacksPerTurn: 2,
    connectivityBonus: 0,
    description: 'Almost never attacks. Hoards dice. Dangerous late-game.',
    minWinProbability: 0.85,
    expansionWeight: 0.6,
    threatWeight: 0.5,
    borderConsolidationWeight: 2.0,
    powerUpPriority: 0.8,
  ),
};

/// Ordered list of all 6 AI personality types.
const List<AIPersonalityType> allPersonalityTypes = <AIPersonalityType>[
  AIPersonalityType.cautious,
  AIPersonalityType.balanced,
  AIPersonalityType.aggressive,
  AIPersonalityType.reckless,
  AIPersonalityType.expansionist,
  AIPersonalityType.turtle,
];

/// Scores a candidate [move] based on the AI's [personality].
/// Higher score = more attractive move.
num scoreMove(
  AIMove move,
  AIPersonality personality,
  GameState state,
) {
  num score = move.advantage;

  if (personality.connectivityBonus > 0) {
    final int playerId = state.currentPlayerIndex;
    final bool wouldConnect = checkConnectivityGain(
      move.defenderId,
      playerId,
      state,
    );
    if (wouldConnect) {
      score += personality.connectivityBonus;
    }
  }

  return score;
}

/// Checks if capturing [targetId] would connect previously disconnected groups
/// of [playerId]'s territories.
bool checkConnectivityGain(
  int targetId,
  int playerId,
  GameState state,
) {
  final List<int> ownedIds = <int>[
    for (final Territory t in state.territories)
      if (t.ownerIndex == playerId) t.id,
  ];

  final int currentComponents = _countPlayerComponents(ownedIds, state);
  final List<int> withTarget = <int>[...ownedIds, targetId];
  final int futureComponents = _countPlayerComponents(withTarget, state);

  return futureComponents < currentComponents;
}

int _countPlayerComponents(
  List<int> territoryIds,
  GameState state,
) {
  if (territoryIds.isEmpty) return 0;
  final Set<int> idSet = territoryIds.toSet();
  final List<(int, int)> edges = <(int, int)>[];

  for (final int id in territoryIds) {
    final Territory t = state.territories[id];
    for (final int nId in t.neighbors) {
      if (idSet.contains(nId)) {
        edges.add((id, nId));
      }
    }
  }

  final Map<int, Set<int>> adjacency = buildAdjacencyMap(edges);
  final List<List<int>> components =
      findConnectedComponents(territoryIds, adjacency);
  return components.length;
}

/// Filters [moves] that meet [personality]'s minimum advantage threshold.
List<AIMove> filterMovesByPersonality(
  List<AIMove> moves,
  AIPersonality personality,
) {
  return <AIMove>[
    for (final AIMove m in moves)
      if (m.advantage >= personality.minAdvantage) m,
  ];
}

/// Picks a random personality type using [rng].
AIPersonalityType getRandomPersonality(SeededRandom rng) {
  final int index = (rng.next() * allPersonalityTypes.length).floor();
  return allPersonalityTypes[index];
}

/* ------------------------------------------------------------------ */
/*  Custom AI Presets                                                  */
/* ------------------------------------------------------------------ */

/// User-defined custom AI preset configuration.
class CustomAIPreset {
  const CustomAIPreset({
    required this.name,
    required this.minAdvantage,
    required this.maxAttacksPerTurn,
    required this.connectivityBonus,
  });

  final String name;
  final int minAdvantage;
  final num maxAttacksPerTurn;
  final num connectivityBonus;

  CustomAIPreset copyWith({
    String? name,
    int? minAdvantage,
    num? maxAttacksPerTurn,
    num? connectivityBonus,
  }) {
    return CustomAIPreset(
      name: name ?? this.name,
      minAdvantage: minAdvantage ?? this.minAdvantage,
      maxAttacksPerTurn: maxAttacksPerTurn ?? this.maxAttacksPerTurn,
      connectivityBonus: connectivityBonus ?? this.connectivityBonus,
    );
  }
}

/// Simple key-value storage adapter interface for custom AI presets.
abstract class PresetStorageAdapter {
  String? getItem(String key);
  void setItem(String key, String value);
  void removeItem(String key);
}

class _InMemoryPresetStorage implements PresetStorageAdapter {
  final Map<String, String> _store = <String, String>{};

  @override
  String? getItem(String key) => _store[key];

  @override
  void setItem(String key, String value) {
    _store[key] = value;
  }

  @override
  void removeItem(String key) {
    _store.remove(key);
  }
}

PresetStorageAdapter _presetStorage = _InMemoryPresetStorage();

/// Configures the storage backend used for custom AI presets.
void setStorageAdapter(PresetStorageAdapter adapter) {
  _presetStorage = adapter;
}

/// Returns the active storage backend for custom AI presets.
PresetStorageAdapter getStorage() => _presetStorage;

const String _customPresetsKey = 'dicewars-custom-ai-presets';

/// Converts a [CustomAIPreset] to an [AIPersonality] usable by the AI engine.
AIPersonality customPresetToPersonality(CustomAIPreset preset) {
  final String maxLabel = preset.maxAttacksPerTurn == double.infinity
      ? '∞'
      : '${preset.maxAttacksPerTurn}';
  final String label = preset.name.isEmpty ? 'Custom' : preset.name;
  return AIPersonality(
    type: AIPersonalityType.balanced,
    label: label,
    minAdvantage: preset.minAdvantage,
    maxAttacksPerTurn: preset.maxAttacksPerTurn,
    connectivityBonus: preset.connectivityBonus,
    description:
        'Custom: adv≥${preset.minAdvantage}, max=$maxLabel, conn=${preset.connectivityBonus}',
  );
}

/// Saves a custom preset. Overwrites if a preset with the same name exists.
void saveCustomPreset(CustomAIPreset preset) {
  final String name = preset.name.trim();
  if (name.isEmpty) return;
  try {
    final List<CustomAIPreset> existing = loadCustomPresets();
    final List<CustomAIPreset> filtered = <CustomAIPreset>[
      for (final CustomAIPreset p in existing)
        if (p.name != name) p,
      preset.copyWith(name: name),
    ];
    final List<Map<String, Object?>> serialized =
        filtered.map(_serializePreset).toList();
    _presetStorage.setItem(_customPresetsKey, jsonEncode(serialized));
  } catch (_) {
    // Storage unavailable — silently ignore.
  }
}

/// Loads all custom presets from storage.
List<CustomAIPreset> loadCustomPresets() {
  try {
    final String? raw = _presetStorage.getItem(_customPresetsKey);
    if (raw == null || raw.isEmpty) return <CustomAIPreset>[];
    final Object? parsed = jsonDecode(raw);
    if (parsed is! List<Object?>) return <CustomAIPreset>[];
    final List<CustomAIPreset> presets = <CustomAIPreset>[];
    for (final Object? item in parsed) {
      if (item is Map<String, Object?>) {
        final CustomAIPreset? preset = _deserializePreset(item);
        if (preset != null && _isValidPreset(preset)) {
          presets.add(preset);
        }
      }
    }
    return presets;
  } catch (_) {
    return <CustomAIPreset>[];
  }
}

/// Deletes a custom preset by [name].
void deleteCustomPreset(String name) {
  try {
    final List<CustomAIPreset> existing = loadCustomPresets();
    final List<CustomAIPreset> filtered = <CustomAIPreset>[
      for (final CustomAIPreset p in existing)
        if (p.name != name) p,
    ];
    _presetStorage.setItem(
      _customPresetsKey,
      jsonEncode(filtered.map(_serializePreset).toList()),
    );
  } catch (_) {
    // Storage unavailable — silently ignore.
  }
}

Map<String, Object?> _serializePreset(CustomAIPreset preset) {
  return <String, Object?>{
    'name': preset.name,
    'minAdvantage': preset.minAdvantage,
    'maxAttacksPerTurn': preset.maxAttacksPerTurn == double.infinity
        ? -1
        : preset.maxAttacksPerTurn,
    'connectivityBonus': preset.connectivityBonus,
  };
}

CustomAIPreset? _deserializePreset(Map<String, Object?> raw) {
  final String name = (raw['name'] ?? '').toString();
  final Object? minAdvObj = raw['minAdvantage'];
  final Object? maxAttObj = raw['maxAttacksPerTurn'];
  final Object? connObj = raw['connectivityBonus'];

  final int minAdvantage = minAdvObj is num ? minAdvObj.toInt() : 1;
  final num maxAttacksPerTurn = maxAttObj == -1
      ? double.infinity
      : (maxAttObj is num ? maxAttObj : double.infinity);
  final num connectivityBonus = connObj is num ? connObj : 0;

  return CustomAIPreset(
    name: name,
    minAdvantage: minAdvantage,
    maxAttacksPerTurn: maxAttacksPerTurn,
    connectivityBonus: connectivityBonus,
  );
}

bool _isValidPreset(CustomAIPreset preset) {
  return preset.name.trim().isNotEmpty &&
      preset.minAdvantage.isFinite &&
      (preset.maxAttacksPerTurn.isFinite ||
          preset.maxAttacksPerTurn == double.infinity) &&
      preset.connectivityBonus.isFinite;
}
