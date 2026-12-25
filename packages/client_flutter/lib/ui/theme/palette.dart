import 'dart:ui';

/// 5-step tactile color ramp for a single player (DS §2.3).
class PlayerRamp {
  const PlayerRamp({
    required this.id,
    required this.name,
    required this.base,
    required this.light,
    required this.deep,
    required this.glow,
    required this.ink,
    required this.sigilChar,
  });

  final int id;
  final String name;

  /// Top face fill color.
  final Color base;

  /// Rim/bevel highlight color.
  final Color light;

  /// Side wall extrusion and contact shadow tint.
  final Color deep;

  /// Bloom and selection glow color.
  final Color glow;

  /// High-contrast text/icon color on [base] (always `#0A0D13` for AAA contrast).
  final Color ink;

  /// Accessible player sigil character (DS §2.4).
  final String sigilChar;
}

/// Core Neo-Tabletop color palette (DS §2).
abstract final class Palette {
  // Surfaces (Slate)
  static const Color board = Color(0xFF0A0D13);
  static const Color boardLift = Color(0xFF0F131B);
  static const Color surface = Color(0xFF121722);
  static const Color surfaceRaised = Color(0xFF1A2030);
  static const Color surfaceHigh = Color(0xFF232B3D);
  static const Color glassFill = Color(0x9E121722); // 62%
  static const Color glassRim = Color(0x1AFFFFFF); // 10%
  static const Color glassShade = Color(0x59000000); // 35%
  static const Color gutter = Color(0xFF07090D);

  // Text & Semantic
  static const Color textPrimary = Color(0xFFF4F7FB);
  static const Color textSecondary = Color(0xFFA9B4C6);
  static const Color textTertiary = Color(0xFF7F8AA0);
  static const Color victory = Color(0xFF34E08A);
  static const Color defeat = Color(0xFFFF7A86);
  static const Color warning = Color(0xFFFFC247);
  static const Color accent = Color(0xFF7CF5FF);

  // Universal ink on player tiles
  static const Color ink = Color(0xFF0A0D13);
}

/// 8-player tactile ramps matching @dicewars/shared color index order (DS §2.3).
abstract final class PlayerPalette {
  static const List<PlayerRamp> ramps = <PlayerRamp>[
    // 0: Cyber Cobalt
    PlayerRamp(
      id: 0,
      name: 'Cyber Cobalt',
      base: Color(0xFF5E9BFF),
      light: Color(0xFF9BC1FF),
      deep: Color(0xFF0E59D5),
      glow: Color(0x8C5E9BFF),
      ink: Palette.ink,
      sigilChar: '◆',
    ),
    // 1: Crimson Rose
    PlayerRamp(
      id: 1,
      name: 'Crimson Rose',
      base: Color(0xFFFF6E88),
      light: Color(0xFFFFABBA),
      deep: Color(0xFFE40F35),
      glow: Color(0x8CFF6E88),
      ink: Palette.ink,
      sigilChar: '▲',
    ),
    // 2: Emerald Moss
    PlayerRamp(
      id: 2,
      name: 'Emerald Moss',
      base: Color(0xFF2ED47A),
      light: Color(0xFF61DE9A),
      deep: Color(0xFF1F6841),
      glow: Color(0x8C2ED47A),
      ink: Palette.ink,
      sigilChar: '●',
    ),
    // 3: Radiant Amber
    PlayerRamp(
      id: 3,
      name: 'Radiant Amber',
      base: Color(0xFFFFB224),
      light: Color(0xFFFFC861),
      deep: Color(0xFF9E6A0A),
      glow: Color(0x8CFFB224),
      ink: Palette.ink,
      sigilChar: '■',
    ),
    // 4: Royal Violet
    PlayerRamp(
      id: 4,
      name: 'Royal Violet',
      base: Color(0xFFB28BFF),
      light: Color(0xFFDBC8FF),
      deep: Color(0xFF651FF1),
      glow: Color(0x8CB28BFF),
      ink: Palette.ink,
      sigilChar: '✦',
    ),
    // 5: Neon Teal
    PlayerRamp(
      id: 5,
      name: 'Neon Teal',
      base: Color(0xFF1FE0CF),
      light: Color(0xFF55E7DB),
      deep: Color(0xFF186D65),
      glow: Color(0x8C1FE0CF),
      ink: Palette.ink,
      sigilChar: '⬢',
    ),
    // 6: Solar Ember
    PlayerRamp(
      id: 6,
      name: 'Solar Ember',
      base: Color(0xFFFF8A3D),
      light: Color(0xFFFFAF7A),
      deep: Color(0xFFB64F0C),
      glow: Color(0x8CFF8A3D),
      ink: Palette.ink,
      sigilChar: '✚',
    ),
    // 7: Pearl Frost
    PlayerRamp(
      id: 7,
      name: 'Pearl Frost',
      base: Color(0xFFDCE3EE),
      light: Color(0xFFFFFFFF),
      deep: Color(0xFF94A3BC),
      glow: Color(0x8CDCE3EE),
      ink: Palette.ink,
      sigilChar: '◐',
    ),
  ];

  /// Neutral / unowned territory ramp.
  static const PlayerRamp neutral = PlayerRamp(
    id: -1,
    name: 'Neutral',
    base: Color(0xFF4A5468),
    light: Color(0xFF5E6A82),
    deep: Color(0xFF1E2330),
    glow: Color(0x404A5468),
    ink: Palette.textPrimary,
    sigilChar: '○',
  );

  /// Returns the [PlayerRamp] for [playerIndex] (`neutral` if `< 0`).
  static PlayerRamp forPlayer(int playerIndex) {
    if (playerIndex < 0 || playerIndex >= ramps.length) {
      return neutral;
    }
    return ramps[playerIndex];
  }
}
