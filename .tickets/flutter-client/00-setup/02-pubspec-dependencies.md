# Ticket 00.2: Pubspec & Core Dependencies

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `01-monorepo-skeleton.md`
- **Target Path**: `packages/client_flutter/pubspec.yaml`

## Description
Configure `pubspec.yaml` with the required production and development dependencies for reactive state management, network, storage, audio, and testing.

## Tasks
- [x] Add production dependencies:
  - `flutter_riverpod`: ^2.5.0 (reactive state management)
  - `collection`: ^1.18.0 (collection utilities & deep equality)
  - `shared_preferences`: ^2.2.0 (local settings & session storage)
  - `socket_io_client`: ^3.0.0 (WebSocket client for Hono server)
  - `http`: ^1.2.0 (REST client for auth and lobby endpoints)
  - `audioplayers`: ^6.0.0 (cross-platform sound playback)
- [x] Add development dependencies:
  - `flutter_test`: sdk: flutter
  - `mocktail`: ^1.0.0 (null-safe mocking library)
  - `flutter_lints`: ^4.0.0 (standard lint rules)
- [x] Run `flutter pub get` and verify dependency resolution succeeds without conflicts.

## Acceptance Criteria
- [x] `pubspec.yaml` resolves cleanly with `flutter pub get`.
- [x] `pubspec.lock` is generated.

## 🎨 Premium Add-On — Visual Assets
- [x] Register bundled fonts (`assets/fonts/`: Unbounded, Inter, JetBrains Mono — OFL) in `flutter: fonts:`; no `google_fonts` package.
- [x] Register `flutter: shaders:` (`shaders/fog.frag`, `shaders/board.frag`) — see Ticket 06.7.
- [x] Register `assets/textures/noise_128.png`, `assets/audio/`.
- [ ] Optional (decided by the spike in 06.1): `flutter_soloud` as low-latency audio backend.
- [x] Minimum Flutter version: the stable release that ships `BackdropGroup` (≥ 3.29); otherwise 05.4 uses the single-filter fallback.
