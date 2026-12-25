import {
  assignTerritories,
  createAllianceState,
  createInitialGameState,
  createPlayer,
  customPresetToPersonality,
  generateMap,
  getRandomPersonality,
  PLAYER_COLORS,
  SeededRandom,
  type GameSetupConfig,
  type GameState,
  type Player,
} from '@dicewars/shared';

export interface LocalMatch {
  state: GameState;
  /** Goes on where the setup stopped: hand it to the controller, so the same seed plays the same match. */
  rng: SeededRandom;
  seed: number;
  players: Player[];
  /** The seat of the person at this computer. Spectators sit behind seat 0. */
  localPlayer: number;
}

const COLOR_NAMES = ['Blue', 'Red', 'Green', 'Yellow', 'Purple', 'Cyan'];

/** A number is taken as it is, any other text is turned into one. Without a seed every match is a new one. */
export function seedFrom(text: string | null): number {
  if (!text) return Date.now();
  const n = Number(text);
  if (Number.isFinite(n) && n > 0) return n;
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  return Math.abs(hash) || 1;
}

/**
 * Sets up a match on this computer. The same configuration with the same seed always gives the same land, owners, dice
 * and opponents, so the order of the random numbers (land, characters, owners and dice) must never change.
 */
export function createLocalMatch(config: GameSetupConfig): LocalMatch {
  const seed = seedFrom(config.mapSeed),
    rng = new SeededRandom(seed),
    { playerCount, spectatorMode } = config;
  const { territories, adjacency } = generateMap(config.territoryCount, rng, 'square', config.mapShape);
  const players = Array.from({ length: playerCount }, (_, i) => {
    if (i === 0 && !spectatorMode) return createPlayer(0, 'Player', true, PLAYER_COLORS[0]);
    const slot = spectatorMode ? i : i - 1,
      name = `AI ${COLOR_NAMES[i]}`;
    const wanted = config.aiPersonalities[slot] ?? 'random',
      custom = config.customAIConfigs?.[slot];
    if (wanted === 'custom' && custom)
      return createPlayer(i, name, false, PLAYER_COLORS[i], 'balanced', customPresetToPersonality(custom));
    return createPlayer(
      i,
      name,
      false,
      PLAYER_COLORS[i],
      wanted === 'random' || wanted === 'custom' ? getRandomPersonality(rng) : wanted,
    );
  });
  assignTerritories(territories, playerCount, rng);
  const state = createInitialGameState(territories, players, adjacency);
  if (config.powerUps) state.powerUpsEnabled = true;
  if (config.alliances ?? true) state.allianceState = createAllianceState(playerCount);
  return { state, rng, seed, players, localPlayer: 0 };
}
