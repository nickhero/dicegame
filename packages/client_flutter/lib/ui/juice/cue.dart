import 'package:flutter/foundation.dart';
import '../../audio/haptics.dart';
import '../../audio/sound_service.dart';

/// Type of timeline cue.
enum CueKind {
  visual,
  audio,
  haptic,
}

/// A timed event on the Juice timeline.
class Cue {
  Cue.visual({
    required this.at,
    required this.visualCallback,
    this.isFlourish = false,
  })  : kind = CueKind.visual,
        sfx = null,
        volume = 1.0,
        pitch = 1.0,
        hapticKind = null;

  Cue.audio({
    required this.at,
    required this.sfx,
    this.volume = 1.0,
    this.pitch = 1.0,
    this.isFlourish = false,
  })  : kind = CueKind.audio,
        visualCallback = null,
        hapticKind = null;

  Cue.haptic({
    required this.at,
    required this.hapticKind,
    this.isFlourish = false,
  })  : kind = CueKind.haptic,
        visualCallback = null,
        sfx = null,
        volume = 1.0,
        pitch = 1.0;

  /// Timeline timestamp in milliseconds.
  final double at;

  /// Kind of cue.
  final CueKind kind;

  /// Visual callback if kind == [CueKind.visual].
  final VoidCallback? visualCallback;

  /// Audio effect if kind == [CueKind.audio].
  final Sfx? sfx;
  final double volume;
  final double pitch;

  /// Haptic kind if kind == [CueKind.haptic].
  final HapticKind? hapticKind;

  /// If true, visual-only cue is dropped when reduceMotion is active.
  final bool isFlourish;

  /// Internal flag indicating whether this cue has been fired.
  bool fired = false;
}
