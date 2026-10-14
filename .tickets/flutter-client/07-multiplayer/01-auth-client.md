# Ticket 07.1: Authentication & Session Client

- **Status**: completed
- **Priority**: 🟡 High
- **Depends on**: `../00-setup/02-pubspec-dependencies.md`
- **Target Path**: `packages/client_flutter/lib/network/auth_client.dart`
- **Test Path**: `packages/client_flutter/test/network/auth_client_test.dart`

## Description
Implement the REST authentication client communicating with the backend server (`/api/auth`). Support registration, login, ephemeral guest sessions, and token persistence in `shared_preferences`.

## Tasks
- [x] Implement `AuthClient`:
  - `POST /api/auth/register`: Create user account with username and password.
  - `POST /api/auth/login`: Authenticate existing account; parse and store JWT token and user profile.
  - `POST /api/auth/guest`: Request ephemeral guest user session and token.
  - `GET /api/auth/me`: Validate stored JWT token on app startup.
- [x] Implement `SessionStorage`:
  - Securely store and retrieve JWT auth token and user profile using `shared_preferences`.
  - Provide `logout()`: clears stored credentials.
- [x] Port unit tests from `packages/client/tests/network/AuthClient.test.ts`.

## Acceptance Criteria
- [x] Client can register, log in, or start a guest session against the server.
- [x] Stored session auto-restores on app launch.
- [x] Tests pass cleanly with `flutter test test/network/auth_client_test.dart`.
