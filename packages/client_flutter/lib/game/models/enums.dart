/// Core domain enumerations for DiceWars engine.
library;

enum GridType {
  square,
  hex,
}

enum MapShape {
  rectangle,
  diamond,
  ring,
  continent,
  islands,
}

enum GamePhase {
  waiting,
  selectingAttacker,
  selectingDefender,
  battle,
  distributing,
  gameOver,
}

enum PowerUpType {
  shield,
  charge,
  fortify,
  reinforce,
}

enum AIPersonalityType {
  cautious,
  balanced,
  aggressive,
  reckless,
  expansionist,
  turtle,
}

enum GameSpeed {
  normal(1.0, 'Normal'),
  fast(0.5, 'Fast'),
  instant(0.0, 'Instant');

  const GameSpeed(this.multiplier, this.label);

  final double multiplier;
  final String label;
}
