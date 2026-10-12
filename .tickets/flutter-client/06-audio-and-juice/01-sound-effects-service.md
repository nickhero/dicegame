# Ticket 06.1: Sound Effects Service & Asset Management

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../00-setup/02-pubspec-dependencies.md`
- **Target Path**: `packages/client_flutter/lib/audio/sound_service.dart`

## Description
Implement the audio manager using `audioplayers` with preloaded sound pools for low-latency playback of sound effects, volume management, and persistent mute settings.

## Tasks
- [ ] Implement `SoundService`:
  - Sound effect cues:
    - `diceRoll`: Rattle of tumbling dice.
    - `diceImpact`: Clatter when dice land.
    - `victoryChime`: Triumphant chime on conquered territory.
    - `defeatThud`: Low thud on failed attack.
    - `turnBell`: Gentle bell on turn start.
    - `click`: Tactile button click.
    - `elimination`: Dramatic chord on player elimination.
  - Preload audio assets into memory pools.
  - Persistent volume level and mute toggle stored via `shared_preferences`.
- [ ] Add sound effect audio assets in `packages/client_flutter/assets/audio/`.

## Acceptance Criteria
- [ ] Sounds play instantly with no noticeable latency.
- [ ] Mute state persists across app restarts.

## 🎨 Premium Add-On — Sound Design Spec
- [ ] Extend the cue list: `diceImpactHeavy`, `diceRollLoop`, `chargeZap`, `shieldClang`, `tick` (reinforcement / dice hop, pitched), `medalChime`, `heartbeat` (clutch slow-mo), `uiHover` (desktop, −18 dB), `toggle`.
- [ ] **Variation**: every impact cue has 3–4 round-robin samples + random pitch ±6% and volume ±1.5 dB → no machine-gun repetition.
- [ ] **Mix buses**: `sfx`, `ui`, `music` with independent volume sliders; ducking: `music` −6 dB during Battle Stage, low-pass (if engine supports filters) during clutch slow-mo.
- [ ] Voice limits: max 6 concurrent `diceImpact`, oldest stolen.
- [ ] Expose `playAt(Sfx, {double pitch, double volume})` returning immediately — scheduling is owned by the Juice Choreographer (06.6).
- [ ] **Engine spike** (½ day): compare `audioplayers` `AudioPool` vs `flutter_soloud` for trigger latency on Android (measure tap→sound with a high-speed camera or loopback). Keep `SoundService` behind an interface so the backend can be swapped. Pitch shifting and filters effectively require `flutter_soloud`.
- [ ] Assets: 48 kHz, mono for SFX, OGG (Android/desktop/web) + CAF/M4A (iOS), peak −1 dBFS, trimmed to zero leading silence (critical for sync!).
