import 'package:client_flutter/game/models/enums.dart';

/// Represents a human or AI player in a DiceWars match.
class Player {
  Player({
    required this.id,
    required this.name,
    required this.color,
    this.isAI = false,
    this.isAlive = true,
    this.personality,
    this.customPersonalityConfig,
    this.reserveDice = 0,
    List<PowerUpType>? powerUps,
  }) : powerUps = powerUps != null
            ? List<PowerUpType>.of(powerUps)
            : <PowerUpType>[];

  factory Player.create({
    required int id,
    required String name,
    required bool isHuman,
    required int color,
    AIPersonalityType? personality,
    Object? customPersonalityConfig,
  }) {
    return Player(
      id: id,
      name: name,
      color: color,
      isAI: !isHuman,
      isAlive: true,
      reserveDice: 0,
      personality: personality,
      customPersonalityConfig: customPersonalityConfig,
    );
  }

  final int id;
  final String name;
  final int color;
  bool isAI;
  bool isAlive;
  AIPersonalityType? personality;
  Object? customPersonalityConfig;
  int reserveDice;
  final List<PowerUpType> powerUps;

  bool get isHuman => !isAI;
  set isHuman(bool value) => isAI = !value;

  static const Object _unset = Object();

  Player copyWith({
    int? id,
    String? name,
    int? color,
    bool? isAI,
    bool? isAlive,
    Object? personality = _unset,
    Object? customPersonalityConfig = _unset,
    int? reserveDice,
    List<PowerUpType>? powerUps,
  }) {
    return Player(
      id: id ?? this.id,
      name: name ?? this.name,
      color: color ?? this.color,
      isAI: isAI ?? this.isAI,
      isAlive: isAlive ?? this.isAlive,
      personality: identical(personality, _unset)
          ? this.personality
          : personality as AIPersonalityType?,
      customPersonalityConfig: identical(customPersonalityConfig, _unset)
          ? this.customPersonalityConfig
          : customPersonalityConfig,
      reserveDice: reserveDice ?? this.reserveDice,
      powerUps: powerUps ?? List<PowerUpType>.of(this.powerUps),
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is Player &&
        other.id == id &&
        other.name == name &&
        other.color == color &&
        other.isAI == isAI &&
        other.isAlive == isAlive &&
        other.personality == personality &&
        other.reserveDice == reserveDice &&
        _listEquals(other.powerUps, powerUps);
  }

  @override
  int get hashCode => Object.hash(
        id,
        name,
        color,
        isAI,
        isAlive,
        personality,
        reserveDice,
        Object.hashAll(powerUps),
      );

  @override
  String toString() =>
      'Player(id: $id, name: $name, isAI: $isAI, isAlive: $isAlive, '
      'reserveDice: $reserveDice, personality: $personality)';
}

bool _listEquals<T>(List<T> a, List<T> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}
