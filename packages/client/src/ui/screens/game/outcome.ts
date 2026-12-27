import {
  checkAchievements,
  GameStats,
  saveMatch,
  saveUnlocked,
  type GameRecorder,
  type GameSetupConfig,
  type GameState,
} from '@dicewars/shared';
import type { Routes } from '../../../app/routes';
import type { Seat } from './rules';

const common = (state: GameState, winner: number | null, seat: Seat) => ({
  winnerName: state.players[winner ?? -1]?.name ?? 'Unknown',
  winnerIndex: winner ?? -1,
  isVictory: winner !== null && winner === seat.player,
  spectatorMode: seat.spectator,
  localPlayer: seat.player,
  playerNames: state.players.map((p) => p.name),
});

/** Closes the books of a match on this computer: history, achievements, and what the result screen shows. */
export function localOutcome(m: {
  state: GameState;
  winner: number | null;
  seat: Seat;
  seed: number;
  config: GameSetupConfig;
  recorder: GameRecorder;
  stats: GameStats;
}): Routes['gameOver'] {
  const { state, winner, seat, seed, config, recorder } = m,
    told = common(state, winner, seat),
    stats = m.stats.getSummary();
  recorder.endCurrentTurn();
  const recording = recorder.getRecording(winner, told.winnerName);
  recording.gameConfig = {
    seed,
    playerCount: config.playerCount,
    territoryCount: config.territoryCount,
    mapShape: config.mapShape ?? 'rectangle',
    speed: config.speed,
    powerUps: !!state.powerUpsEnabled,
    fogOfWar: config.fogOfWar ?? false,
    alliances: !!state.allianceState,
    spectatorMode: seat.spectator,
    undoEnabled: config.undoEnabled ?? true,
  };
  saveMatch(recording, stats);
  const fresh = checkAchievements({
    stats,
    recording,
    isVictory: told.isVictory,
    territoryCount: state.territories.length,
  });
  if (fresh.length) saveUnlocked(fresh);
  return {
    ...told,
    stats,
    recording,
    newAchievements: fresh.map(({ id, name, emoji, description }) => ({ id, name, emoji, description })),
    config,
  };
}

export function onlineOutcome(
  state: GameState,
  winner: number | null,
  seat: Seat,
  stats?: Record<string, unknown>,
): Routes['gameOver'] {
  return {
    ...common(state, winner, seat),
    stats: (stats && GameStats.deserializeStats(stats)) ?? undefined,
    newAchievements: [],
    online: true,
  };
}
