import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Semantic haptic impact categories.
enum HapticKind {
  selection,
  light,
  medium,
  heavy,
}

/// User preference for haptic feedback intensity.
enum HapticIntensity {
  off,
  subtle,
  full;

  static HapticIntensity fromString(String? val) {
    return switch (val) {
      'subtle' => HapticIntensity.subtle,
      'off' => HapticIntensity.off,
      _ => HapticIntensity.full,
    };
  }
}

/// Abstract platform delegate to allow mock testing and multi-platform safety.
abstract class HapticPlatformDelegate {
  Future<void> selectionClick();
  Future<void> lightImpact();
  Future<void> mediumImpact();
  Future<void> heavyImpact();
  Future<void> vibrate();
}

/// Default system haptic delegate using Flutter's [HapticFeedback].
class SystemHapticPlatformDelegate implements HapticPlatformDelegate {
  @override
  Future<void> selectionClick() async {
    try {
      await HapticFeedback.selectionClick();
    } catch (_) {}
  }

  @override
  Future<void> lightImpact() async {
    try {
      await HapticFeedback.lightImpact();
    } catch (_) {}
  }

  @override
  Future<void> mediumImpact() async {
    try {
      await HapticFeedback.mediumImpact();
    } catch (_) {}
  }

  @override
  Future<void> heavyImpact() async {
    try {
      await HapticFeedback.heavyImpact();
    } catch (_) {}
  }

  @override
  Future<void> vibrate() async {
    try {
      await HapticFeedback.vibrate();
    } catch (_) {}
  }
}

/// Manages tactile haptic pulses with rate-limiting, intensity scaling, and persistence.
class AppHaptics with ChangeNotifier {
  AppHaptics({
    HapticPlatformDelegate? delegate,
    SharedPreferences? prefs,
  })  : _delegate = delegate ?? SystemHapticPlatformDelegate(),
        _prefs = prefs;

  final HapticPlatformDelegate _delegate;
  SharedPreferences? _prefs;

  bool _isEnabled = true;
  HapticIntensity _intensity = HapticIntensity.full;
  DateTime? _lastPulseTime;

  /// Minimum time between haptic pulses to prevent hardware buzzing.
  static const int minPulseIntervalMs = 45;

  bool get isEnabled => _isEnabled && _intensity != HapticIntensity.off;
  HapticIntensity get intensity => _intensity;

  /// Initializes preferences.
  Future<void> initialize({SharedPreferences? prefs}) async {
    if (prefs != null) {
      _prefs = prefs;
    } else {
      _prefs ??= await SharedPreferences.getInstance();
    }

    _isEnabled = _prefs?.getBool('haptics_enabled') ?? true;
    _intensity = HapticIntensity.fromString(_prefs?.getString('haptics_intensity'));
    notifyListeners();
  }

  Future<void> setEnabled(bool enabled) async {
    if (_isEnabled == enabled) return;
    _isEnabled = enabled;
    await _prefs?.setBool('haptics_enabled', enabled);
    notifyListeners();
  }

  Future<void> setIntensity(HapticIntensity intensity) async {
    if (_intensity == intensity) return;
    _intensity = intensity;
    await _prefs?.setString('haptics_intensity', intensity.name);
    notifyListeners();
  }

  /// Triggers a haptic pulse according to the active intensity and rate limits.
  Future<void> trigger(HapticKind kind) async {
    if (!isEnabled) return;

    final now = DateTime.now();
    if (_lastPulseTime != null &&
        now.difference(_lastPulseTime!).inMilliseconds < minPulseIntervalMs) {
      return; // Throttled to prevent buzzing
    }
    _lastPulseTime = now;

    // Subtle intensity downscales heavy and medium impacts to light/selection
    final effectiveKind = switch (_intensity) {
      HapticIntensity.subtle => switch (kind) {
          HapticKind.heavy || HapticKind.medium => HapticKind.light,
          _ => HapticKind.selection,
        },
      _ => kind,
    };

    switch (effectiveKind) {
      case HapticKind.selection:
        await _delegate.selectionClick();
      case HapticKind.light:
        await _delegate.lightImpact();
      case HapticKind.medium:
        await _delegate.mediumImpact();
      case HapticKind.heavy:
        await _delegate.heavyImpact();
    }
  }

  // --- Semantic Actions ---

  /// Button taps and UI clicks.
  void tap() => unawaited(trigger(HapticKind.selection));

  /// Desktop / stylus hover tick (no-op on touch).
  void hoverTick() {
    // Graceful no-op unless on hardware that supports micro-ticks
  }

  /// Territory selected on board.
  void territorySelected() => unawaited(trigger(HapticKind.selection));

  /// Single die landing or dice toss.
  void diceRolled() => unawaited(trigger(HapticKind.light));
  void dieSettled() => unawaited(trigger(HapticKind.light));

  /// Territory conquered.
  void territoryConquered() => unawaited(trigger(HapticKind.medium));
  void conquest() => unawaited(trigger(HapticKind.medium));

  /// Attack repelled.
  void repelled() => unawaited(trigger(HapticKind.light));

  /// Dramatic clutch impact.
  void clutchImpact() => unawaited(trigger(HapticKind.medium));

  /// Turn start tick.
  void turnStart() => unawaited(trigger(HapticKind.selection));

  /// Turn timer warning tick.
  void timerWarning() => unawaited(trigger(HapticKind.light));

  /// Player eliminated — double heavy impact spaced by 90ms.
  void playerEliminated() => eliminated();

  void eliminated() {
    unawaited(trigger(HapticKind.heavy));
    Future.delayed(const Duration(milliseconds: 90), () {
      _lastPulseTime = null; // Bypass rate limiter for intentional double thump
      unawaited(trigger(HapticKind.heavy));
    });
  }
}

/// Global Riverpod provider for haptics service.
final appHapticsProvider = ChangeNotifierProvider<AppHaptics>((ref) {
  final haptics = AppHaptics();
  unawaited(haptics.initialize());
  return haptics;
});
