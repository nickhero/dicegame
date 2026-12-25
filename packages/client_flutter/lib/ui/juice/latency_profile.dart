import 'package:flutter/foundation.dart';

/// Platform-specific audio and haptic pre-fire latency compensation.
///
/// Targets perceived sync within ITU-R BT.1359 tolerances (+45 / -125 ms):
/// audio lands 0-15 ms after visual impact frame, haptics at the impact frame.
class LatencyProfile {
  const LatencyProfile({
    required this.audioPreFire,
    required this.hapticPreFire,
  });

  /// Milliseconds to trigger audio before the visual impact frame.
  final double audioPreFire;

  /// Milliseconds to trigger haptics before the visual impact frame.
  final double hapticPreFire;

  /// Returns the default latency profile for the current runtime platform.
  factory LatencyProfile.forCurrentPlatform({
    TargetPlatform? platform,
    bool isWeb = kIsWeb,
    double androidCalibration = 40.0,
  }) {
    if (isWeb) {
      return const LatencyProfile(audioPreFire: 30.0, hapticPreFire: 0.0);
    }

    final target = platform ?? defaultTargetPlatform;
    switch (target) {
      case TargetPlatform.iOS:
        return const LatencyProfile(audioPreFire: 12.0, hapticPreFire: 8.0);
      case TargetPlatform.android:
        return LatencyProfile(
          audioPreFire: androidCalibration.clamp(10.0, 100.0),
          hapticPreFire: 18.0,
        );
      case TargetPlatform.macOS:
      case TargetPlatform.windows:
      case TargetPlatform.linux:
      case TargetPlatform.fuchsia:
        return const LatencyProfile(audioPreFire: 18.0, hapticPreFire: 0.0);
    }
  }
}
