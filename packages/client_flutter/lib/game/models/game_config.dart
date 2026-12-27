import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/models/enums.dart';

/// Configuration options for initializing a DiceWars match.
class GameConfig {
  const GameConfig({
    this.playerCount = defaultPlayerCount,
    this.territoryCount = defaultTerritoryCount,
    this.mapSeed,
    this.speed = GameSpeed.normal,
    this.aiPersonalities = const <AIPersonalityType?>[],
    this.mapShape = MapShape.rectangle,
    this.gridType = GridType.square,
    this.fogOfWar = false,
    this.powerUps = false,
    this.spectatorMode = false,
    this.undoEnabled = true,
    this.alliances = true,
  });

  final int playerCount;
  final int territoryCount;
  final String? mapSeed;
  final GameSpeed speed;
  final List<AIPersonalityType?> aiPersonalities;
  final MapShape mapShape;
  final GridType gridType;
  final bool fogOfWar;
  final bool powerUps;
  final bool spectatorMode;
  final bool undoEnabled;
  final bool alliances;

  static const Object _unset = Object();

  GameConfig copyWith({
    int? playerCount,
    int? territoryCount,
    Object? mapSeed = _unset,
    GameSpeed? speed,
    List<AIPersonalityType?>? aiPersonalities,
    MapShape? mapShape,
    GridType? gridType,
    bool? fogOfWar,
    bool? powerUps,
    bool? spectatorMode,
    bool? undoEnabled,
    bool? alliances,
  }) {
    return GameConfig(
      playerCount: playerCount ?? this.playerCount,
      territoryCount: territoryCount ?? this.territoryCount,
      mapSeed: identical(mapSeed, _unset) ? this.mapSeed : mapSeed as String?,
      speed: speed ?? this.speed,
      aiPersonalities: aiPersonalities ?? this.aiPersonalities,
      mapShape: mapShape ?? this.mapShape,
      gridType: gridType ?? this.gridType,
      fogOfWar: fogOfWar ?? this.fogOfWar,
      powerUps: powerUps ?? this.powerUps,
      spectatorMode: spectatorMode ?? this.spectatorMode,
      undoEnabled: undoEnabled ?? this.undoEnabled,
      alliances: alliances ?? this.alliances,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is GameConfig &&
        other.playerCount == playerCount &&
        other.territoryCount == territoryCount &&
        other.mapSeed == mapSeed &&
        other.speed == speed &&
        _personalityListEquals(other.aiPersonalities, aiPersonalities) &&
        other.mapShape == mapShape &&
        other.gridType == gridType &&
        other.fogOfWar == fogOfWar &&
        other.powerUps == powerUps &&
        other.spectatorMode == spectatorMode &&
        other.undoEnabled == undoEnabled &&
        other.alliances == alliances;
  }

  @override
  int get hashCode => Object.hash(
        playerCount,
        territoryCount,
        mapSeed,
        speed,
        Object.hashAll(aiPersonalities),
        mapShape,
        gridType,
        fogOfWar,
        powerUps,
        spectatorMode,
        undoEnabled,
        alliances,
      );
}

bool _personalityListEquals(
  List<AIPersonalityType?> a,
  List<AIPersonalityType?> b,
) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}
