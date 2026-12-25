/**
 * Opens a screen directly, only in development: http://localhost:<port>/?dev=screen&screen=<name>
 * On the page: `__app` is the app. `screen=game` starts a local match (seed, players, lands, shape, fog=1, powers=1, spectate=1, speed=normal|fast|instant);
 * `screen=gameOver` and `screen=replay` first play a whole match between computers without showing it (won=1).
 */
import {
  DEFAULT_SETUP,
  GameRecorder,
  GameStats,
  PLAYER_COLORS,
  SeededRandom,
  createInitialGameState,
  createPlayer,
  generateMap,
  assignTerritories,
  type GameSetupConfig,
  type MapShape,
} from '@dicewars/shared';
import { LocalGameController } from '../controllers/LocalGameController';
import type { App } from '../app/app';
import type { RouteName } from '../app/routes';

const configOf = (q: URLSearchParams): GameSetupConfig => ({
  ...DEFAULT_SETUP,
  aiPersonalities: [...DEFAULT_SETUP.aiPersonalities],
  playerCount: Number(q.get('players') ?? 4),
  territoryCount: Number(q.get('lands') ?? 28),
  mapSeed: q.get('seed') ?? '42',
  mapShape: (q.get('shape') ?? 'rectangle') as MapShape,
  fogOfWar: q.has('fog'),
  powerUps: q.has('powers'),
  spectatorMode: q.has('spectate'),
  speed: (q.get('speed') ?? 'normal') as GameSetupConfig['speed'],
});

/** A whole match between computers, as fast as it can be played. */
export async function playedMatch(q: URLSearchParams) {
  const c = configOf(q),
    rng = new SeededRandom(Number(c.mapSeed) || 42),
    { territories, adjacency } = generateMap(c.territoryCount, rng, 'square', c.mapShape);
  assignTerritories(territories, c.playerCount, rng);
  const state = createInitialGameState(
    territories,
    Array.from({ length: c.playerCount }, (_, i) =>
      createPlayer(
        i,
        `AI ${['Blue', 'Red', 'Green', 'Yellow', 'Purple', 'Cyan'][i]}`,
        false,
        PLAYER_COLORS[i],
        'aggressive',
      ),
    ),
    adjacency,
  );
  state.powerUpsEnabled = c.powerUps;
  const recorder = new GameRecorder(),
    stats = new GameStats();
  recorder.setInitialState(state.territories, state.players, state.adjacency, c.powerUps);
  stats.recordTurnStart(state);
  recorder.startTurn(1, state.currentPlayerIndex);
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 20000),
      g = new LocalGameController(
        state,
        0,
        rng,
        recorder,
        stats,
        false,
        {
          onStateUpdate: () => {},
          onGameOver: () => {
            clearTimeout(t);
            resolve();
          },
        },
        { speed: 'instant', spectatorMode: true },
      );
    g.start();
  });
  recorder.endCurrentTurn();
  const winner = state.winner ?? 0,
    name = state.players[winner].name,
    recording = recorder.getRecording(state.winner, name);
  recording.gameConfig = {
    seed: Number(c.mapSeed) || 42,
    playerCount: c.playerCount,
    territoryCount: c.territoryCount,
    mapShape: c.mapShape,
    speed: 'instant',
    powerUps: c.powerUps,
    fogOfWar: false,
    alliances: false,
    spectatorMode: true,
    undoEnabled: false,
  };
  return {
    config: c,
    winner,
    name,
    recording,
    stats: stats.getSummary(),
    playerNames: state.players.map((p) => p.name),
  };
}

export async function openScreen(app: App, q: URLSearchParams): Promise<void> {
  Object.assign(window, { __app: app });
  const name = (q.get('screen') ?? 'menu') as RouteName;
  if (name === 'game') return app.go('game', { config: configOf(q) });
  if (name === 'gameOver' || name === 'replay') {
    const m = await playedMatch(q);
    if (name === 'replay') return app.go('replay', { recording: m.recording });
    return app.go('gameOver', {
      winnerName: m.name,
      winnerIndex: m.winner,
      isVictory: q.has('won'),
      spectatorMode: q.has('spectate'),
      stats: m.stats,
      playerNames: m.playerNames,
      recording: m.recording,
      config: m.config,
      newAchievements: q.has('won')
        ? [
            { id: 'first_victory', name: 'First Victory', emoji: '🏆', description: 'Win your first game' },
            { id: 'conqueror', name: 'Conqueror', emoji: '👑', description: 'Own every territory' },
          ]
        : [],
    });
  }
  await app.go(name, q.has('multiplayer') ? { multiplayer: true } : ({} as never));
}
