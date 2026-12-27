import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:client_flutter/audio/sound_service.dart';

class MockAudioPlayerAdapter extends Mock implements AudioPlayerAdapter {}

void main() {
  late MockAudioPlayerAdapter mockPlayer;
  late SoundService soundService;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    mockPlayer = MockAudioPlayerAdapter();
    when(() => mockPlayer.playAsset(
          any(),
          volume: any(named: 'volume'),
          playbackRate: any(named: 'playbackRate'),
        )).thenAnswer((_) async {});
    when(() => mockPlayer.stop()).thenAnswer((_) async {});
    when(() => mockPlayer.setVolume(any())).thenAnswer((_) async {});
    when(() => mockPlayer.dispose()).thenAnswer((_) async {});

    soundService = SoundService(playerFactory: () => mockPlayer);
  });

  test('play triggers player playAsset with correct asset path and volume', () async {
    await soundService.initialize();
    await soundService.play(Sfx.click, volume: 0.8);

    verify(() => mockPlayer.playAsset(
          'audio/click.wav',
          volume: any(named: 'volume', that: closeTo(0.8, 0.001)),
          playbackRate: 1.0,
        )).called(1);
  });

  test('muting suppresses all sound playback calls', () async {
    await soundService.initialize();
    await soundService.setMuted(true);
    expect(soundService.isMuted, isTrue);

    await soundService.play(Sfx.diceRoll);
    await soundService.play(Sfx.victoryChime);

    verifyNever(() => mockPlayer.playAsset(any(), volume: any(named: 'volume'), playbackRate: any(named: 'playbackRate')));
  });

  test('volume adjustment scales final volume across buses', () async {
    await soundService.initialize();
    await soundService.setSfxVolume(0.5);
    await soundService.setUiVolume(0.4);

    expect(soundService.sfxVolume, closeTo(0.5, 0.001));
    expect(soundService.uiVolume, closeTo(0.4, 0.001));

    // SFX cue (0.5 bus volume * 1.0 requested = 0.5)
    await soundService.play(Sfx.diceImpact);
    verify(() => mockPlayer.playAsset(
          'audio/dice_impact.wav',
          volume: any(named: 'volume', that: closeTo(0.5, 0.001)),
          playbackRate: any(named: 'playbackRate'),
        )).called(1);

    // UI cue (0.4 bus volume * 0.5 requested = 0.2)
    await soundService.play(Sfx.click, volume: 0.5);
    verify(() => mockPlayer.playAsset(
          'audio/click.wav',
          volume: any(named: 'volume', that: closeTo(0.2, 0.001)),
          playbackRate: any(named: 'playbackRate'),
        )).called(1);
  });

  test('voice limit drops excessive concurrent diceImpact sounds', () async {
    await soundService.initialize();

    // Trigger 10 rapid dice impacts (limit is 6)
    for (int i = 0; i < 10; i++) {
      await soundService.play(Sfx.diceImpact);
    }

    verify(() => mockPlayer.playAsset(
          'audio/dice_impact.wav',
          volume: any(named: 'volume'),
          playbackRate: any(named: 'playbackRate'),
        )).called(6);
  });

  test('persists volume and mute settings to SharedPreferences', () async {
    final prefs = await SharedPreferences.getInstance();
    await soundService.initialize(prefs: prefs);

    await soundService.setMuted(true);
    await soundService.setSfxVolume(0.65);
    await soundService.setUiVolume(0.75);
    await soundService.setMusicVolume(0.85);

    expect(prefs.getBool('audio_muted'), isTrue);
    expect(prefs.getDouble('audio_sfx_vol'), closeTo(0.65, 0.001));
    expect(prefs.getDouble('audio_ui_vol'), closeTo(0.75, 0.001));
    expect(prefs.getDouble('audio_music_vol'), closeTo(0.85, 0.001));

    // Reinitialize new service instance to verify restoration
    final service2 = SoundService(playerFactory: () => mockPlayer);
    await service2.initialize(prefs: prefs);

    expect(service2.isMuted, isTrue);
    expect(service2.sfxVolume, closeTo(0.65, 0.001));
    expect(service2.uiVolume, closeTo(0.75, 0.001));
    expect(service2.musicVolume, closeTo(0.85, 0.001));
  });
}
