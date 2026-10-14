# Ticket 07.5: Multiplayer Screens & Real-Time Chat

- **Status**: completed
- **Priority**: 🟡 High
- **Depends on**: `02-lobby-client.md`, `04-online-game-controller.md`, `../05-singleplayer-ui/01-app-theme-and-design-system.md`
- **Target Path**: `packages/client_flutter/lib/ui/screens/` and `in_game_chat_sheet.dart`

## Description
Build the multiplayer user interface: User authentication screen, live lobby browser, waiting room with slot management, and in-game live room chat overlay.

## Tasks
- [x] Implement `LoginScreen`:
  - Username and password inputs with validation.
  - "Login" and "Register" actions.
  - "Play as Guest" quick-start button.
- [x] Implement `LobbyScreen`:
  - Real-time room list showing host, player capacity (e.g. 2/4), map shape, and size.
  - "Create Room" modal with full match setup configurator.
  - "Join Room" and "Spectate" buttons.
- [x] Implement `WaitingRoomScreen`:
  - Player slot grid (Human names, open slots, AI slots).
  - Slot actions: Add AI, Remove AI, Swap Slot.
  - Ready toggle button ("Ready" / "Not Ready").
  - Start Game button (enabled for host when all players are ready).
  - Pre-match room chat.
- [x] Implement `InGameChatSheet`:
  - Sliding bottom sheet / drawer with chat messages colored by player.
  - Text input field with send button and unread message badge on HUD.

## Acceptance Criteria
- [x] Clean, intuitive flow through Login -> Lobby -> Waiting Room -> Game.
- [x] Real-time slot and ready updates synchronize smoothly.
- [x] In-game chat delivers messages instantly with player color coding.
