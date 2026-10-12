# Ticket 00.1: Monorepo & Directory Skeleton Setup

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: none
- **Target Path**: `packages/client_flutter/`

## Description
Initialize the `packages/client_flutter` package inside the monorepo workspace. Set up directory conventions, multiplatform support (macOS, iOS, Android, Linux, Windows, Web), and `.gitignore` configuration for Flutter build artifacts.

## Tasks
- [ ] Initialize `packages/client_flutter` using Flutter CLI with bundle identifier `com.dicewars.client`.
- [ ] Ensure project directory layout:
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
  │   ├── audio/
  │   ├── controllers/
  │   ├── game/
  │   ├── network/
  │   └── ui/
  ├── pubspec.yaml
  └── analysis_options.yaml
  ```
- [ ] Add `.gitignore` rules in `packages/client_flutter/.gitignore` for `.dart_tool/`, `build/`, `*.mode1v3`, `.flutter-plugins`, etc.

## Acceptance Criteria
- [ ] Directory `packages/client_flutter` is initialized with standard platform runners and `lib/` skeleton.
- [ ] Flutter build artifacts are ignored by git.
