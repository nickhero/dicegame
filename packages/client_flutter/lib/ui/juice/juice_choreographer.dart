import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../audio/haptics.dart';
import '../../audio/sound_service.dart';
import 'cue.dart';
import 'latency_profile.dart';

/// Represents an orchestrated multi-modal timeline of visual, audio, and haptic events.
class JuiceTimeline {
  JuiceTimeline({
    required this.id,
    required this.soundService,
    required this.haptics,
    required this.latencyProfile,
    this.timeScale = 1.0,
    this.motionScale = 1.0,
    this.reduceMotion = false,
  });

  final String id;
  final SoundService soundService;
  final AppHaptics haptics;
  final LatencyProfile latencyProfile;

  double timeScale;
  final double motionScale;
  final bool reduceMotion;

  final List<Cue> _cues = [];
  bool _isCancelled = false;
  bool _isSkipped = false;
  Completer<void>? _playCompleter;
  Timer? _tickTimer;
  double _tau = 0.0;

  double get currentTime => _tau;
  bool get isRunning => _playCompleter != null && !_playCompleter!.isCompleted;

  /// Adds a visual event to the timeline.
  JuiceTimeline visual(double at, VoidCallback action, {bool isFlourish = false}) {
    _cues.add(Cue.visual(at: at, visualCallback: action, isFlourish: isFlourish));
    return this;
  }

  /// Adds an audio cue to the timeline.
  JuiceTimeline audio(
    double at,
    Sfx sfx, {
    double volume = 1.0,
    double pitch = 1.0,
    bool isFlourish = false,
  }) {
    _cues.add(Cue.audio(at: at, sfx: sfx, volume: volume, pitch: pitch, isFlourish: isFlourish));
    return this;
  }

  /// Adds a haptic pulse to the timeline.
  JuiceTimeline haptic(double at, HapticKind kind, {bool isFlourish = false}) {
    _cues.add(Cue.haptic(at: at, hapticKind: kind, isFlourish: isFlourish));
    return this;
  }

  /// Dynamically updates the time scale (e.g. for clutch slow-mo).
  void setTimeScale(double scale) {
    timeScale = scale.clamp(0.0, 5.0);
  }

  /// Skips immediately to the end state, collapsing audio and dropping haptics.
  void skip() {
    if (_isSkipped || _isCancelled) return;
    _isSkipped = true;
    _tickTimer?.cancel();
    _tickTimer = null;

    bool hadPendingAudio = false;

    // Flush all un-fired cues
    for (final cue in _cues) {
      if (cue.fired) continue;
      cue.fired = true;

      if (cue.kind == CueKind.visual && (!reduceMotion || !cue.isFlourish)) {
        try {
          cue.visualCallback?.call();
        } catch (e) {
          debugPrint('Error during skip visual callback: $e');
        }
      } else if (cue.kind == CueKind.audio) {
        hadPendingAudio = true;
      }
      // Haptics are dropped on skip
    }

    // Play a single summary audio impact if pending audio was skipped
    if (hadPendingAudio) {
      soundService.playAt(Sfx.diceImpact, volume: 0.8);
    }

    if (_playCompleter != null && !_playCompleter!.isCompleted) {
      _playCompleter!.complete();
    }
  }

  /// Cancels and aborts the timeline.
  void cancel() {
    _isCancelled = true;
    _tickTimer?.cancel();
    _tickTimer = null;
    if (_playCompleter != null && !_playCompleter!.isCompleted) {
      _playCompleter!.complete();
    }
  }

  /// Starts playback of the timeline until all cues have fired.
  Future<void> play() async {
    if (_cues.isEmpty) return;
    if (_playCompleter != null && !_playCompleter!.isCompleted) {
      return _playCompleter!.future;
    }

    final completer = Completer<void>();
    _playCompleter = completer;
    _tau = 0.0;
    _isSkipped = false;
    _isCancelled = false;

    // Instant / zero motion scale skips immediately to end state
    if (motionScale <= 0.001) {
      skip();
      return;
    }

    final maxAt = _cues.map((c) => c.at).reduce(math.max);
    DateTime lastTime = DateTime.now();

    _tickTimer = Timer.periodic(const Duration(milliseconds: 16), (timer) {
      if (_isCancelled || _isSkipped) {
        timer.cancel();
        return;
      }

      final now = DateTime.now();
      final deltaMs = now.difference(lastTime).inMicroseconds / 1000.0;
      lastTime = now;

      final effectiveTimeScale = reduceMotion ? math.min(timeScale, 0.35) : timeScale;
      _tau += deltaMs * effectiveTimeScale * motionScale;

      _dispatchDueCues(_tau);

      // Check if all cues have been fired and we're past the timeline end
      final allFired = _cues.every((c) => c.fired);
      if (allFired && _tau >= maxAt + 50.0) {
        timer.cancel();
        _tickTimer = null;
        if (!completer.isCompleted) {
          completer.complete();
        }
      }
    });

    return completer.future;
  }

  void _dispatchDueCues(double tau) {
    for (final cue in _cues) {
      if (cue.fired) continue;
      if (reduceMotion && cue.isFlourish) {
        cue.fired = true;
        continue;
      }

      switch (cue.kind) {
        case CueKind.visual:
          if (tau >= cue.at) {
            cue.fired = true;
            try {
              cue.visualCallback?.call();
            } catch (e) {
              debugPrint('Error running visual cue: $e');
            }
          }
        case CueKind.audio:
          // Audio fires early by latency compensation preFire
          final fireAt = cue.at - latencyProfile.audioPreFire;
          if (tau >= fireAt) {
            cue.fired = true;
            if (cue.sfx != null) {
              soundService.playAt(cue.sfx!, volume: cue.volume, pitch: cue.pitch);
            }
          }
        case CueKind.haptic:
          // Haptics fire early by latency compensation preFire
          final fireAt = cue.at - latencyProfile.hapticPreFire;
          if (tau >= fireAt) {
            cue.fired = true;
            if (cue.hapticKind != null) {
              unawaited(haptics.trigger(cue.hapticKind!));
            }
          }
      }
    }
  }
}

/// Central Juice Choreographer for audio, visual, and haptic synchronization.
class JuiceChoreographer with ChangeNotifier {
  JuiceChoreographer({
    required this.soundService,
    required this.haptics,
    LatencyProfile? latencyProfile,
  }) : latencyProfile = latencyProfile ?? LatencyProfile.forCurrentPlatform();

  final SoundService soundService;
  final AppHaptics haptics;
  final LatencyProfile latencyProfile;

  final Map<String, JuiceTimeline> _activeTimelines = {};

  /// Creates and registers an orchestrated timeline.
  JuiceTimeline createTimeline({
    required String id,
    double timeScale = 1.0,
    double motionScale = 1.0,
    bool reduceMotion = false,
  }) {
    // Cancel any previous timeline with the same ID
    _activeTimelines[id]?.cancel();

    final timeline = JuiceTimeline(
      id: id,
      soundService: soundService,
      haptics: haptics,
      latencyProfile: latencyProfile,
      timeScale: timeScale,
      motionScale: motionScale,
      reduceMotion: reduceMotion,
    );
    _activeTimelines[id] = timeline;
    return timeline;
  }

  /// Cancels an active timeline.
  void cancel(String id) {
    _activeTimelines.remove(id)?.cancel();
  }

  /// Skips an active timeline to its end state.
  void skip(String id) {
    _activeTimelines[id]?.skip();
  }

  @override
  void dispose() {
    for (final tl in _activeTimelines.values) {
      tl.cancel();
    }
    _activeTimelines.clear();
    super.dispose();
  }
}

/// Riverpod provider for the global Juice Choreographer.
final juiceChoreographerProvider = Provider<JuiceChoreographer>((ref) {
  final sound = ref.watch(soundServiceProvider);
  final haptics = ref.watch(appHapticsProvider);
  return JuiceChoreographer(soundService: sound, haptics: haptics);
});
