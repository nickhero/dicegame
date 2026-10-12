# 02 - Port AI Personalities, Power-Ups and Tactical Systems

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `01-dart-core-engine-port.md`
- **Target Directory**: `packages/client_flutter/lib/game/engine/`

## Description

Port the advanced gameplay mechanics and AI decision engine into Dart: the 6 distinctive AI personalities, tactical power-ups system, fog-of-war vision masking, diplomatic alliances, and state snapshot undo functionality. These systems complete the full offline singleplayer feature set with 100% parity to the TypeScript implementation.

---

## Subtasks

### 02.1 AI Personalities & Configuration
- **Files**:
  - `packages/client_flutter/lib/game/engine/ai_personality.dart`
  - `packages/client_flutter/test/game/ai_personality_test.dart`
- [ ] Define `AIPersonalityType` enum:
  - `cautious`: High win probability threshold (~75%+), avoids risky attacks, prioritizes perimeter defense.
  - `balanced`: Moderate threshold (~60%), balances expansion with border consolidation.
  - `aggressive`: Low threshold (~45%), relentlessly attacks weaker neighbors, targets high-value territories.
  - `reckless`: Attacks on even odds (~35%+), ignores border security, chases high dice stacks.
  - `expansionist`: Focuses on maximizing connected territory count (LCC) to maximize reinforcement gain.
  - `turtle`: Hoards dice on a compact core, rarely initiates attacks unless attacked first or holding overwhelming 8-to-1 advantage.
- [ ] Define personality tuning weights:
  - `minWinProbability`, `expansionWeight`, `threatWeight`, `borderConsolidationWeight`, `powerUpPriority`.

### 02.2 AI Decision Engine & Move Planner
- **Files**:
  - `packages/client_flutter/lib/game/engine/ai_player.dart`
  - `packages/client_flutter/test/game/ai_player_test.dart`
- [ ] Implement `AIPlayer.chooseMoves(GameState state, int playerIndex)`:
  - Identify all valid attack pairs `(fromId, toId)` where `fromId` is owned, `toId` is enemy/neutral, adjacent, and `dice > 1`.
  - Filter out allied targets (active non-aggression pacts).
  - Score each candidate move based on player's `AIPersonality` weights:
    - Expected win probability (via `estimateWinProbability`).
    - Strategic value (breaking enemy LCC, expanding own LCC, eliminating a player, capturing a power-up).
    - Risk evaluation (leaving source territory vulnerable to counter-attack).
  - Return ordered queue of attacks to execute during the turn.
- [ ] Implement maximum attack limits per turn based on personality (e.g. Turtle stops after 0-1 moves, Aggressive exhausts all viable dice).

### 02.3 Tactical Power-Ups Lifecycle
- **Files**:
  - `packages/client_flutter/lib/game/engine/power_ups.dart`
  - `packages/client_flutter/test/game/power_ups_test.dart`
- [ ] Define `PowerUpType` enum:
  - `shield`: Adds +3 defense bonus to territory when defending.
  - `charge`: Adds +2 dice to territory roll when attacking.
  - `fortify`: Sets territory minimum defense dice or prevents loss of more than 50% dice.
  - `reinforce`: Instantly grants +3 bonus dice to the territory on capture.
- [ ] Implement power-up spawning:
  - Spawn random power-up on neutral or unoccupied territory periodically or upon map generation when power-ups option is enabled.
- [ ] Implement capture and consumption:
  - Moving onto a territory with a power-up claims it.
  - Passive items (Shield) remain on the territory; active consumable items trigger on action.

### 02.4 Fog of War System
- **Files**:
  - `packages/client_flutter/lib/game/engine/fog_of_war.dart`
  - `packages/client_flutter/test/game/fog_of_war_test.dart`
- [ ] Implement `FogOfWarFilter`:
  - Calculate visibility set for a given player:
    - Visible = all owned territories + all immediate adjacent neighbors.
  - Obscured = territories outside visibility range (hide exact dice count and owner color, rendering as shadowy/fogged terrain).
  - Provide `GameState.filterForPlayer(int playerIndex)` method returning masked state view for UI rendering.

### 02.5 Diplomatic Alliances & Negotiation
- **Files**:
  - `packages/client_flutter/lib/game/engine/alliance.dart`
  - `packages/client_flutter/test/game/alliance_test.dart`
- [ ] Model `AllianceState`:
  - Active pacts between player pairs `(playerA, playerB)` with remaining turn duration.
  - Player reputation scores (penalties for breaking alliances early).
- [ ] Implement alliance proposals and AI responses:
  - AI evaluates incoming proposals based on personality (Cautious/Turtle more likely to accept, Aggressive less likely) and shared threats (common border with the match leader).
  - Rule enforcement: Players in active alliance cannot attack each other's territories.

### 02.6 Game State Snapshot & Undo System
- **Files**:
  - `packages/client_flutter/lib/game/engine/game_state_snapshot.dart`
  - `packages/client_flutter/test/game/game_state_snapshot_test.dart`
- [ ] Implement immutable snapshot / rollback mechanism:
  - Capture state at beginning of human turn and before each attack.
  - Implement `undoAttack()`: restores previous board state, rolls, and active player selection (allowed in singleplayer when `undoEnabled` is true).

### 02.7 AI vs AI Automated Fuzz & Simulation Testing
- **Files**:
  - `packages/client_flutter/test/game/ai_simulation_test.dart`
- [ ] Run 100 automated headless matches between diverse AI personalities (2 to 6 players, square and hex grids).
- [ ] Assert that 100% of matches terminate with a valid winner within maximum turn limits (< 200 turns) without exceptions or infinite loops.

---

## Acceptance Criteria
- [ ] All 6 AI personalities behave distinctly according to their strategic weights.
- [ ] Power-ups correctly modify battle math and spawn deterministically.
- [ ] Fog-of-war correctly masks hidden territory state.
- [ ] Alliances enforce non-aggression and AI responds to proposals dynamically.
- [ ] Undo restores identical state snapshots without corruption.
- [ ] Automated headless 100-game AI simulation passes with 0 errors.
