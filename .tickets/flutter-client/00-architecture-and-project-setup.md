# 00 - Architecture and Flutter Project Setup

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: none
- **Target Directory**: `packages/client_flutter/`

## Description

Initialize the Flutter client application package inside the monorepo at `packages/client_flutter`. Configure multiplatform support (macOS, Windows, Linux, iOS, Android, Web), setup strict linting rules adhering to modern idiomatic Dart, install core architectural libraries (Riverpod for state management, testing utilities), and integrate headless test and build scripts into the root `package.json`.

---

## Subtasks

### 00.1 Monorepo & Directory Skeleton Setup
- [ ] Initialize `packages/client_flutter` as a Flutter project:
  - App ID / bundle identifier: `com.dicewars.client`
  - Target platforms: macOS, iOS, Android, Linux, Windows, Web.
- [ ] Configure `.gitignore` for Flutter/Dart build artifacts (`.dart_tool/`, `build/`, `*.mode1v3`, `.flutter-plugins`, etc.).
- [ ] Establish package directory structure:
  ```text
  packages/client_flutter/
  ├── lib/
  │   ├── main.dart
  │   ├── audio/
  │   ├── controllers/
  │   ├── game/
  │   │   ├── engine/
  │   │   └── models/
  │   ├── network/
  │   └── ui/
  │       ├── animations/
  │       ├── painters/
  │       ├── screens/
  │       └── widgets/
  ├── test/
  │   ├── controllers/
  │   ├── game/
  │   ├── network/
  │   └── ui/
  ├── pubspec.yaml
  └── analysis_options.yaml
  ```

### 00.2 Dependency Management (`pubspec.yaml`)
- [ ] Define core production dependencies:
  - `flutter_riverpod`: State management & reactive dependency injection.
  - `collection`: Deep equality & collection utilities.
  - `shared_preferences`: Persistent user settings & auth tokens.
  - `socket_io_client`: WebSocket communication with Hono server.
  - `http`: REST client for auth & lobby APIs.
  - `audioplayers`: Cross-platform sound effect playback.
- [ ] Define development dependencies:
  - `flutter_test`: Widget & headless unit testing.
  - `mocktail`: Null-safe mocking for unit tests.
  - `flutter_lints`: Baseline Flutter lint rules.

### 00.3 Linter & Code Standards Setup (`analysis_options.yaml`)
- [ ] Configure strict static analysis rules:
  - `avoid_empty_else`: true
  - `avoid_relative_lib_imports`: true
  - `prefer_const_constructors`: true
  - `prefer_const_declarations`: true
  - `prefer_final_locals`: true
  - `unnecessary_nullable_for_final_variable_declarations`: true
  - `always_declare_return_types`: true
- [ ] Ensure `flutter analyze` runs with zero warnings or errors.

### 00.4 Monorepo Root Script Integration (`package.json`)
- [ ] Add root package scripts in `/package.json`:
  - `"test:flutter"`: `cd packages/client_flutter && flutter test`
  - `"analyze:flutter"`: `cd packages/client_flutter && flutter analyze`
  - `"run:flutter"`: `cd packages/client_flutter && flutter run`
- [ ] Update `npm run test:all` or add an optional hook to run Flutter tests when Flutter SDK is installed.

### 00.5 Verification & CI Smoke Test
- [ ] Write a baseline smoke test in `packages/client_flutter/test/smoke_test.dart`.
- [ ] Run `flutter analyze` and `flutter test` in headless terminal to verify clean execution.

---

## Acceptance Criteria
- [ ] `packages/client_flutter` exists and builds cleanly.
- [ ] `flutter analyze` passes with 0 issues.
- [ ] `flutter test` executes headlessly and passes.
- [ ] Monorepo root `npm run test:flutter` functions correctly.
