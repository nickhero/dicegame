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
