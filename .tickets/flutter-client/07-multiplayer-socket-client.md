# 07 - Multiplayer Socket Client and Online Game Integration

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `03-game-controllers-and-state-management.md`, `05-singleplayer-ui-and-screens.md`
- **Target Directory**: `packages/client_flutter/lib/network/` and `packages/client_flutter/lib/ui/screens/`

## Description

Connect the Flutter client to the existing backend server (`packages/server` via Hono HTTP and Socket.IO). Implement user authentication (JWT credentials + one-click guest mode), real-time lobby room discovery, waiting room preparation with AI slot management, turn timer countdowns, in-game room chat, and the `OnlineGameController` to bring the Flutter client into 100% feature parity with the online multiplayer experience.

---

## Subtasks

### 07.1 Authentication & Session Client (`AuthClient`)
- **Files**:
  - `packages/client_flutter/lib/network/auth_client.dart`
  - `packages/client_flutter/lib/network/auth_models.dart`
  - `packages/client_flutter/test/network/auth_client_test.dart`
- [ ] Implement REST endpoints against backend (`/api/auth`):
  - `POST /api/auth/register`: Create account with username and password.
  - `POST /api/auth/login`: Authenticate existing account, receive JWT token.
  - `POST /api/auth/guest`: Generate ephemeral guest user session and token.
  - `GET /api/auth/me`: Validate existing token.
- [ ] Persist JWT auth token and user profile in `shared_preferences`.
- [ ] Provide `AuthStateNotifier` with `currentUser`, `isAuthenticated`, `isGuest`.

### 07.2 Real-time Lobby Client (`LobbyClient`)
- **Files**:
  - `packages/client_flutter/lib/network/lobby_client.dart`
  - `packages/client_flutter/lib/network/lobby_models.dart`
  - `packages/client_flutter/test/network/lobby_client_test.dart`
- [ ] Implement REST & WebSocket `/lobby` client:
  - `GET /api/games`: Fetch initial list of open waiting games.
  - `POST /api/games`: Create new game room with custom `GameConfig`.
  - Connect to Socket.IO namespace `http://localhost:3001/lobby` with auth token.
  - Listen for real-time room broadcasts:
    - `lobby:gameList`: Full list sync.
    - `lobby:gameCreated`: Incremental game added.
    - `lobby:gameUpdated`: Player count or status change.
    - `lobby:gameRemoved`: Game started or cancelled.

### 07.3 Game Socket Client (`GameSocketService`)
- **Files**:
  - `packages/client_flutter/lib/network/game_socket_service.dart`
  - `packages/client_flutter/lib/network/wire_deserializer.dart`
- [ ] Establish connection to Socket.IO namespace `/game` with auth token.
- [ ] Implement wire format deserializer:
  - Convert `WireGameState` (compressed integer arrays for territories and players) into Flutter `GameState` models.
- [ ] Subscribe to server push events:
  - `game:stateUpdate`: Authoritative game state sync.
  - `game:battleResult`: Battle resolution with rolls, totals, and winner.
  - `game:turnChanged`: Active turn advancement with reinforcement count.
  - `game:turnTimer`: Remaining turn timer seconds.
  - `game:playerDisconnected` / `game:playerReconnected`: Network status alerts.
  - `game:chatMessage`: In-game chat broadcast.
  - `game:allianceProposal` / `game:allianceFormed` / `game:allianceBroken`: Diplomacy events.

### 07.4 `OnlineGameController` Implementation
- **Files**:
  - `packages/client_flutter/lib/controllers/online_game_controller.dart`
  - `packages/client_flutter/test/controllers/online_game_controller_test.dart`
- [ ] Implement `GameController` interface for online matches:
  - Forward player actions to server via socket emits with acknowledgements:
    - `selectTerritory(id)`: Local selection state only.
    - `executeAttack(fromId, toId)`: Emits `action:attack` to server.
    - `endTurn()`: Emits `action:endTurn` to server.
    - `surrender()`: Emits `action:surrender` to server.
    - `proposeAlliance(playerIndex)`: Emits `action:proposeAlliance` to server.
  - Translate incoming server events into controller streams (`battleStream`, `toastStream`, `turnTimerStream`).
  - Gracefully handle disconnects and auto-reconnect within grace period.

### 07.5 Online Multiplayer UI Screens
- **Files**:
  - `packages/client_flutter/lib/ui/screens/login_screen.dart`
  - `packages/client_flutter/lib/ui/screens/lobby_screen.dart`
  - `packages/client_flutter/lib/ui/screens/waiting_room_screen.dart`
  - `packages/client_flutter/lib/ui/widgets/in_game_chat_sheet.dart`
- [ ] Build `LoginScreen`:
  - Username & password fields with form validation.
  - "Login" and "Register" actions.
  - "Continue as Guest" quick button.
- [ ] Build `LobbyScreen`:
  - Active game room list showing host name, player count (e.g. 2/4), map shape, and size.
  - Filter by map shape and game status.
  - "Create Game" dialog with full room config options.
  - "Join Game" and "Spectate" buttons.
- [ ] Build `WaitingRoomScreen`:
  - Grid of player slots (Human names, open slots, AI slots).
  - Host controls: "Add AI", "Remove AI", "Swap Slot".
  - Player controls: "Ready Up" toggle button.
  - Integrated chat window for pre-game banter.
  - Host "Start Game" button (enabled when all humans are ready).
- [ ] Build In-Game Chat Sheet (`InGameChatSheet`):
  - Bottom sheet or slide-out side panel for live match chat.
  - Message bubble list colored by player owner color.
  - Text input field with send button and unread indicator badge on the in-game HUD.

### 07.6 Network & Integration Tests
- **Files**:
  - `packages/client_flutter/test/network/full_online_flow_test.dart`
- [ ] Test mock socket flow:
  - Mock connection, authentication, room join, state updates, and attack resolution.
  - Test reconnection recovery after simulated socket disconnect.

---

## Acceptance Criteria
- [ ] User can authenticate via credentials or one-click guest mode.
- [ ] Live games appear in lobby in real-time via WebSocket broadcasts.
- [ ] Waiting room allows AI slot configuration and ready synchronization.
- [ ] `OnlineGameController` delivers seamless online play with authoritative server sync.
- [ ] In-game chat and turn timers function smoothly during live multiplayer games.
- [ ] Network unit tests pass with `flutter test test/network/`.
