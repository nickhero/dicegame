/// Core game constants — pure Dart, zero Flutter/UI imports.
library;

/// Classic player color palette (6-player offline default + 2 online slots).
const List<int> playerColors = <int>[
  0x2196F3, // Blue
  0xF44336, // Red
  0x4CAF50, // Green
  0xFF9800, // Orange
  0x9C27B0, // Purple
  0x00BCD4, // Cyan
  0xFF8A3D, // Solar Ember (7p)
  0xDCE3EE, // Pearl Frost (8p)
];

/// Original TypeScript shared `PLAYER_COLORS` hex values.
const List<int> legacySharedPlayerColors = <int>[
  0x4A90D9, // Blue (human)
  0xD94A4A, // Red
  0x4AD94A, // Green
  0xD9D94A, // Yellow
  0xD94AD9, // Purple
  0x4AD9D9, // Cyan
  0xD9914A, // Orange
  0x914AD9, // Violet
];

const int minPlayers = 2;
const int maxPlayers = 6;
const int maxOnlinePlayers = 8;

const int minDicePerTerritory = 1;
const int maxDicePerTerritory = 8;
const int maxReserveDice = 32;

const int defaultTerritoryCount = 28;
const int defaultPlayerCount = 4;

const int gameWidth = 1100;
const int gameHeight = 700;

const int gridCols = 20;
const int gridRows = 16;
const double cellSize = 32.0;
const double mapOffsetX = 220.0;
const double mapOffsetY = 60.0;

const int chargeExtraDice = 2;
const int shieldDefenseBonus = 3;
const int maxPowerUpsOnMap = 4;
const int defaultAllianceDuration = 5;
const int minReputationForProposal = 20;
const int betrayalReputationPenalty = 25;
const int allianceExpireReputationBonus = 5;
