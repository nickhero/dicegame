# Ticket 00.4: Monorepo Root Script Integration

- **Status**: done
- **Priority**: 🔴 Critical
- **Depends on**: `03-analysis-options-and-lints.md`
- **Target Path**: `package.json`

## Description
Integrate Flutter client commands into the root npm scripts so that linting, testing, and running can be orchestrated from the root workspace.

## Tasks
- [x] Add root npm scripts in `package.json`:
  - `"test:flutter"`: `cd packages/client_flutter && flutter test`
  - `"analyze:flutter"`: `cd packages/client_flutter && flutter analyze`
  - `"run:flutter"`: `cd packages/client_flutter && flutter run`
- [x] Ensure scripts fail with appropriate exit codes when Flutter tests or analysis fail.

## Acceptance Criteria
- [x] Running `npm run analyze:flutter` executes `flutter analyze` from root.
- [x] Running `npm run test:flutter` executes `flutter test` from root.
