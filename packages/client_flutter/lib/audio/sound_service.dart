import 'dart:async';
import 'dart:math' as math;
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Semantic sound effect cues across gameplay, battle, and UI.
enum Sfx {
  diceRoll('audio/dice_roll.wav', SoundBus.sfx),
  diceImpact('audio/dice_impact.wav', SoundBus.sfx),
  diceImpactHeavy('audio/dice_impact_heavy.wav', SoundBus.sfx),
  diceRollLoop('audio/dice_roll_loop.wav', SoundBus.sfx),
  victoryChime('audio/victory_chime.wav', SoundBus.sfx),
  defeatThud('audio/defeat_thud.wav', SoundBus.sfx),
  turnBell('audio/turn_bell.wav', SoundBus.ui),
  click('audio/click.wav', SoundBus.ui),
  elimination('audio/elimination.wav', SoundBus.sfx),
  chargeZap('audio/charge_zap.wav', SoundBus.sfx),
  shieldClang('audio/shield_clang.wav', SoundBus.sfx),
  tick('audio/tick.wav', SoundBus.sfx),
  medalChime('audio/medal_chime.wav', SoundBus.ui),
  heartbeat('audio/heartbeat.wav', SoundBus.sfx),
  uiHover('audio/ui_hover.wav', SoundBus.ui),
  toggle('audio/toggle.wav', SoundBus.ui);

  const Sfx(this.assetPath, this.bus);

  final String assetPath;
  final SoundBus bus;
}

/// Independent audio mix buses.
enum SoundBus {
  sfx,
  ui,
  music,
}

/// Abstract player interface to decouple audioplayers implementation from unit tests.
abstract class AudioPlayerAdapter {
  Future<void> playAsset(String path, {double volume = 1.0, double playbackRate = 1.0});
  Future<void> stop();
  Future<void> setVolume(double volume);
  Future<void> dispose();
}

/// Default AudioPlayer adapter wrapping package:audioplayers.
class RealAudioPlayerAdapter implements AudioPlayerAdapter {
  RealAudioPlayerAdapter({AudioPlayer? player}) : _player = player ?? AudioPlayer();

  final AudioPlayer _player;

  @override
  Future<void> playAsset(String path, {double volume = 1.0, double playbackRate = 1.0}) async {
    await _player.setVolume(volume.clamp(0.0, 1.0));
    if (playbackRate != 1.0) {
      await _player.setPlaybackRate(playbackRate.clamp(0.5, 2.0));
    }
    // AssetSource in audioplayers assumes assets/ prefix by default.
    await _player.play(AssetSource(path));
  }

  @override
  Future<void> stop() async {
    await _player.stop();
  }

  @override
  Future<void> setVolume(double volume) async {
    await _player.setVolume(volume.clamp(0.0, 1.0));
  }

  @override
  Future<void> dispose() async {
    await _player.dispose();
  }
}

/// Manages sound effects, preloaded pools, volume sliders, and mute persistence.
class SoundService with ChangeNotifier {
  SoundService({
    AudioPlayerAdapter Function()? playerFactory,
    SharedPreferences? prefs,
    math.Random? random,
  })  : _playerFactory = playerFactory ?? (() => RealAudioPlayerAdapter()),
        _prefs = prefs,
        _random = random ?? math.Random();

  final AudioPlayerAdapter Function() _playerFactory;
  SharedPreferences? _prefs;
  final math.Random _random;

  bool _isMuted = false;
  double _sfxVolume = 1.0;
  double _uiVolume = 1.0;
  double _musicVolume = 0.8;

  // Voice limiting: track active impact timestamps to cap at 6 concurrent.
  static const int maxConcurrentDiceImpacts = 6;
  final List<DateTime> _recentImpacts = [];

  // Pool of reusable players for fast one-shots.
  final List<AudioPlayerAdapter> _activePlayers = [];

  bool get isMuted => _isMuted;
  double get sfxVolume => _sfxVolume;
  double get uiVolume => _uiVolume;
  double get musicVolume => _musicVolume;

  /// Loads saved volume and mute preferences.
  Future<void> initialize({SharedPreferences? prefs}) async {
    if (prefs != null) {
      _prefs = prefs;
    } else {
      _prefs ??= await SharedPreferences.getInstance();
    }

    _isMuted = _prefs?.getBool('audio_muted') ?? false;
    _sfxVolume = (_prefs?.getDouble('audio_sfx_vol') ?? 1.0).clamp(0.0, 1.0);
    _uiVolume = (_prefs?.getDouble('audio_ui_vol') ?? 1.0).clamp(0.0, 1.0);
    _musicVolume = (_prefs?.getDouble('audio_music_vol') ?? 0.8).clamp(0.0, 1.0);
    notifyListeners();
  }

  Future<void> setMuted(bool muted) async {
    if (_isMuted == muted) return;
    _isMuted = muted;
    await _prefs?.setBool('audio_muted', muted);
    notifyListeners();
  }

  Future<void> toggleMute() async {
    await setMuted(!_isMuted);
  }

  Future<void> setSfxVolume(double volume) async {
    _sfxVolume = volume.clamp(0.0, 1.0);
    await _prefs?.setDouble('audio_sfx_vol', _sfxVolume);
    notifyListeners();
  }

  Future<void> setUiVolume(double volume) async {
    _uiVolume = volume.clamp(0.0, 1.0);
    await _prefs?.setDouble('audio_ui_vol', _uiVolume);
    notifyListeners();
  }

  Future<void> setMusicVolume(double volume) async {
    _musicVolume = volume.clamp(0.0, 1.0);
    await _prefs?.setDouble('audio_music_vol', _musicVolume);
    notifyListeners();
  }

  /// Plays a sound effect cue immediately with optional pitch and volume modifiers.
  Future<void> play(
    Sfx cue, {
    double volume = 1.0,
    double pitch = 1.0,
    bool addVariation = false,
  }) async {
    if (_isMuted) return;

    // Bus master volume
    final double busVolume = switch (cue.bus) {
      SoundBus.sfx => _sfxVolume,
      SoundBus.ui => _uiVolume,
      SoundBus.music => _musicVolume,
    };

    if (busVolume <= 0.001) return;

    // Voice limiting for dice impact cues (max 6 within 80ms)
    if (cue == Sfx.diceImpact || cue == Sfx.diceImpactHeavy) {
      final now = DateTime.now();
      _recentImpacts.removeWhere((t) => now.difference(t).inMilliseconds > 80);
      if (_recentImpacts.length >= maxConcurrentDiceImpacts) {
        return; // Voice limit reached; drop excess impact
      }
      _recentImpacts.add(now);
    }

    double finalVolume = volume * busVolume;
    double finalPitch = pitch;

    if (addVariation) {
      // Random pitch ±6% (0.94 .. 1.06)
      finalPitch *= 0.94 + _random.nextDouble() * 0.12;
      // Random volume ±1.5 dB (approx 0.84 .. 1.0)
      finalVolume *= 0.84 + _random.nextDouble() * 0.16;
    }

    try {
      final player = _playerFactory();
      _activePlayers.add(player);
      await player.playAsset(
        cue.assetPath,
        volume: finalVolume.clamp(0.0, 1.0),
        playbackRate: finalPitch.clamp(0.5, 2.0),
      );
    } catch (e) {
      // Audio playback errors (e.g. headless tests without sound card) are gracefully absorbed
      debugPrint('SoundService play error for ${cue.name}: $e');
    }
  }

  /// Fire-and-forget play method for timeline and choreography scheduling.
  void playAt(Sfx cue, {double volume = 1.0, double pitch = 1.0, bool addVariation = false}) {
    unawaited(play(cue, volume: volume, pitch: pitch, addVariation: addVariation));
  }

  @override
  void dispose() {
    for (final player in _activePlayers) {
      unawaited(player.dispose());
    }
    _activePlayers.clear();
    super.dispose();
  }
}

/// Global Riverpod provider for sound effects service.
final soundServiceProvider = ChangeNotifierProvider<SoundService>((ref) {
  final service = SoundService();
  unawaited(service.initialize());
  return service;
});
