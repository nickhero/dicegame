# Ticket 07.2: Real-time Lobby Client

- **Status**: completed
- **Priority**: 🟡 High
- **Depends on**: `01-auth-client.md`
- **Target Path**: `packages/client_flutter/lib/network/lobby_client.dart`
- **Test Path**: `packages/client_flutter/test/network/lobby_client_test.dart`

## Description
Implement the REST and Socket.IO client for the `/lobby` namespace. Support game room discovery, room creation, joining, and real-time room status updates.

## Tasks
- [x] Implement REST endpoints:
  - `GET /api/games`: Fetch open waiting games.
  - `POST /api/games`: Create a new game room with custom `GameConfig`.
- [x] Connect to Socket.IO `/lobby` namespace:
  - Supply JWT token in handshake authentication headers.
  - Subscribe to real-time events:
    - `lobby:gameList`: Full initial game list sync.
    - `lobby:gameCreated`: Incremental game added to list.
    - `lobby:gameUpdated`: Player count or status change.
    - `lobby:gameRemoved`: Game started or cancelled.
- [x] Port unit tests from `packages/client/tests/network/LobbyClient.test.ts`.

## Acceptance Criteria
- [x] Lobby streams real-time updates as games are created, joined, or closed.
- [x] Tests pass cleanly with `flutter test test/network/lobby_client_test.dart`.
