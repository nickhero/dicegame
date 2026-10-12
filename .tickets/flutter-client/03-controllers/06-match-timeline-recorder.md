# Ticket 03.6: Match Timeline Recorder

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `02-local-game-controller.md`
- **Target Path**: `packages/client_flutter/lib/controllers/match_timeline.dart`
- **Test Path**: `packages/client_flutter/test/controllers/match_timeline_test.dart`

## Description
Record per-round match telemetry so the Game Over screen (05.6) can draw the territory graph and award medals.
Pure Dart, no Flutter imports, fed by controller events (works identically for `OnlineGameController` later).

## Tasks
- [ ] `MatchTimeline` with:
  - `territoriesPerRound: List<List<int>>` and `dicePerRound` (snapshot at each round end, per player).
  - `battles: List<BattleRecord>` (attacker, defender, dice counts, odds before roll, result, power-ups used, round).
  - `eliminations: List<(playerId, round)>`, `peakLcc` per player.
- [ ] Derived stats: most conquests, most defenses, lowest-odds win, David win (1–2 vs 7–8), total turns, biggest swing round.
- [ ] Subscribe in `LocalGameController`; expose via Riverpod provider.
- [ ] Unit tests with a seeded AI-only match: values consistent with final state.

## Acceptance Criteria
- [ ] Recorder adds < 1 ms per round and stores ≤ 200 KB for a 200-round match.
- [ ] Derived medals deterministic for a given seed.
