import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:client_flutter/audio/sound_service.dart';
import 'package:client_flutter/audio/haptics.dart';
import 'package:client_flutter/ui/juice/latency_profile.dart';
import 'package:client_flutter/ui/juice/juice_choreographer.dart';

class TestAudioPlayerAdapter implements AudioPlayerAdapter {
  final List<String> playedAssets = [];

  @override
  Future<void> playAsset(String path, {double volume = 1.0, double playbackRate = 1.0}) async {
    playedAssets.add(path);
  }

  @override
  Future<void> stop() async {}

  @override
  Future<void> setVolume(double volume) async {}

  @override
  Future<void> dispose() async {}
}

class TestHapticDelegate implements HapticPlatformDelegate {
  final List<String> triggeredHaptics = [];

  @override
  Future<void> selectionClick() async => triggeredHaptics.add('selection');

  @override
  Future<void> lightImpact() async => triggeredHaptics.add('light');

  @override
  Future<void> mediumImpact() async => triggeredHaptics.add('medium');

  @override
  Future<void> heavyImpact() async => triggeredHaptics.add('heavy');

  @override
  Future<void> vibrate() async => triggeredHaptics.add('vibrate');
}

void main() {
  late TestAudioPlayerAdapter audioAdapter;
  late TestHapticDelegate hapticDelegate;
  late SoundService soundService;
  late AppHaptics haptics;
  late LatencyProfile latencyProfile;
  late JuiceChoreographer choreographer;

  setUp(() {
    audioAdapter = TestAudioPlayerAdapter();
    hapticDelegate = TestHapticDelegate();
    soundService = SoundService(playerFactory: () => audioAdapter);
    haptics = AppHaptics(delegate: hapticDelegate);
    // Custom test profile: audio 20ms pre-fire, haptic 10ms pre-fire
    latencyProfile = const LatencyProfile(audioPreFire: 20.0, hapticPreFire: 10.0);
    choreographer = JuiceChoreographer(
      soundService: soundService,
      haptics: haptics,
      latencyProfile: latencyProfile,
    );
  });

  test('LatencyProfile defaults assign proper per-platform offsets', () {
    final iosProfile = LatencyProfile.forCurrentPlatform(
      platform: TargetPlatform.iOS,
      isWeb: false,
    );
    expect(iosProfile.audioPreFire, equals(12.0));
    expect(iosProfile.hapticPreFire, equals(8.0));

    final webProfile = LatencyProfile.forCurrentPlatform(isWeb: true);
    expect(webProfile.audioPreFire, equals(30.0));
    expect(webProfile.hapticPreFire, equals(0.0));

    final androidProfile = LatencyProfile.forCurrentPlatform(
      platform: TargetPlatform.android,
      isWeb: false,
      androidCalibration: 45.0,
    );
    expect(androidProfile.audioPreFire, equals(45.0));
    expect(androidProfile.hapticPreFire, equals(18.0));
  });

  test('JuiceTimeline dispatches visual, audio, and haptic cues in scheduled order', () async {
    final visualEvents = <String>[];

    final timeline = choreographer.createTimeline(id: 'test-1')
      ..visual(30, () => visualEvents.add('v1'))
      ..audio(40, Sfx.click)
      ..haptic(40, HapticKind.selection)
      ..visual(60, () => visualEvents.add('v2'));

    await timeline.play();

    expect(visualEvents, equals(['v1', 'v2']));
    expect(audioAdapter.playedAssets, contains('audio/click.wav'));
    expect(hapticDelegate.triggeredHaptics, contains('selection'));
  });

  test('JuiceTimeline skip executes pending visuals, drops haptics, and produces summary impact', () async {
    final visualEvents = <String>[];

    final timeline = choreographer.createTimeline(id: 'test-skip')
      ..visual(500, () => visualEvents.add('v_delayed'))
      ..audio(600, Sfx.victoryChime)
      ..haptic(600, HapticKind.heavy);

    // Call skip right after play begins
    final future = timeline.play();
    timeline.skip();
    await future;

    // Delayed visual must have executed to arrive at correct end state
    expect(visualEvents, contains('v_delayed'));
    // Haptic should have been dropped
    expect(hapticDelegate.triggeredHaptics, isEmpty);
    // Audio collapsed to summary impact
    expect(audioAdapter.playedAssets, contains('audio/dice_impact.wav'));
  });

  test('JuiceTimeline drops flourish cues when reduceMotion is true', () async {
    final visualEvents = <String>[];

    final timeline = choreographer.createTimeline(
      id: 'test-reduce-motion',
      reduceMotion: true,
    )
      ..visual(20, () => visualEvents.add('core'))
      ..visual(30, () => visualEvents.add('flourish_particle'), isFlourish: true);

    await timeline.play();

    expect(visualEvents, contains('core'));
    expect(visualEvents, isNot(contains('flourish_particle')));
  });

  test('JuiceTimeline cancel stops execution immediately without hanging', () async {
    final visualEvents = <String>[];

    final timeline = choreographer.createTimeline(id: 'test-cancel')
      ..visual(200, () => visualEvents.add('should_not_run'));

    final future = timeline.play();
    timeline.cancel();
    await future;

    expect(visualEvents, isEmpty);
  });
}
