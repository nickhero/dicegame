# Ticket 00.2: Pubspec & Core Dependencies

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-monorepo-skeleton.md`
- **Target Path**: `packages/client_flutter/pubspec.yaml`

## Description
Configure `pubspec.yaml` with the required production and development dependencies for reactive state management, network, storage, audio, and testing.

## Tasks
- [ ] Add production dependencies:
  - `flutter_riverpod`: ^2.5.0 (reactive state management)
  - `collection`: ^1.18.0 (collection utilities & deep equality)
  - `shared_preferences`: ^2.2.0 (local settings & session storage)
  - `socket_io_client`: ^3.0.0 (WebSocket client for Hono server)
  - `http`: ^1.2.0 (REST client for auth and lobby endpoints)
  - `audioplayers`: ^6.0.0 (cross-platform sound playback)
- [ ] Add development dependencies:
  - `flutter_test`: sdk: flutter
  - `mocktail`: ^1.0.0 (null-safe mocking library)
  - `flutter_lints`: ^4.0.0 (standard lint rules)
- [ ] Run `flutter pub get` and verify dependency resolution succeeds without conflicts.

## Acceptance Criteria
- [ ] `pubspec.yaml` resolves cleanly with `flutter pub get`.
- [ ] `pubspec.lock` is generated.

## 🎨 Premium Add-On — Visual Assets
- [ ] Register bundled fonts (`assets/fonts/`: Unbounded, Inter, JetBrains Mono — OFL) in `flutter: fonts:`; no `google_fonts` package.
- [ ] Register `flutter: shaders:` (`shaders/fog.frag`, `shaders/board.frag`) — see Ticket 06.7.
- [ ] Register `assets/textures/noise_128.png`, `assets/audio/`.
- [ ] Optional (decided by the spike in 06.1): `flutter_soloud` as low-latency audio backend.
- [ ] Minimum Flutter version: the stable release that ships `BackdropGroup` (≥ 3.29); otherwise 05.4 uses the single-filter fallback.
