# Ticket 07.3: Game Socket Service & Wire Deserializer

- **Status**: completed
- **Priority**: 🟡 High
- **Depends on**: `01-auth-client.md`, `../01-core-engine/02-core-domain-models-and-constants.md`
- **Target Path**: `packages/client_flutter/lib/network/game_socket_service.dart` and `wire_deserializer.dart`
- **Test Path**: `packages/client_flutter/test/network/deserialize_state_test.dart`

## Description
Implement the Socket.IO `/game` namespace client and wire protocol deserializer. Convert server compressed array formats (`WireGameState`) into typed Flutter `GameState` models.

## Tasks
- [x] Implement `WireDeserializer`:
  - Decode `WireGameState` (compressed integer arrays representing territory owners and dice counts) into Dart `GameState` and `Territory` objects.
  - Port test vectors from `packages/client/tests/network/deserializeState.test.ts`.
- [x] Implement `GameSocketService`:
  - Connect to `/game` namespace with JWT auth token.
  - Subscribe to server pushes:
    - `game:stateUpdate`: Authoritative game state updates.
    - `game:battleResult`: Battle rolls, totals, and winner outcome.
    - `game:turnChanged`: Active turn advancement with reinforcement count.
    - `game:turnTimer`: Remaining turn timer seconds.
    - `game:playerDisconnected` / `game:playerReconnected`: Network status events.
    - `game:chatMessage`: In-game chat broadcast.
    - `game:allianceProposal` / `game:allianceFormed` / `game:allianceBroken`: Diplomacy events.
- [x] Support socket reconnection and graceful state recovery within the 30-second grace period.

## Acceptance Criteria
- [x] Wire state deserializes accurately to domain models with zero loss of fidelity.
- [x] Tests pass cleanly with `flutter test test/network/deserialize_state_test.dart`.
