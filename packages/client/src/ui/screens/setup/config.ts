import {
  getRandomPersonality,
  getStorage,
  loadPreferences,
  savePreferences,
  TERRITORY_PRESETS,
  type CustomAIPreset,
  type GameSetupConfig,
  type MapShape,
  type PersonalityType,
} from '@dicewars/shared';
import type { CreateGameRequest } from '../../../network/LobbyClient';

export type Character = GameSetupConfig['aiPersonalities'][number];
/** Who may sit on a free chair of an online game: a person, or a computer. */
export type Seat = 'open' | 'random' | PersonalityType;

export const SIZES: readonly { value: number; label: string; title: string }[] = [
  { value: TERRITORY_PRESETS.small, label: 'S', title: 'Small' },
  { value: TERRITORY_PRESETS.medium, label: 'M', title: 'Medium' },
  { value: TERRITORY_PRESETS.standard, label: 'L', title: 'Large' },
  { value: TERRITORY_PRESETS.large, label: 'XL', title: 'Very large' },
  { value: TERRITORY_PRESETS.huge, label: 'XXL', title: 'Huge' },
].map((s) => ({ ...s, title: `${s.title}: ${s.value} territories` }));
export const SHAPES: readonly { value: MapShape; label: string }[] = [
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'ring', label: 'Ring' },
  { value: 'continent', label: 'Continent' },
  { value: 'islands', label: 'Islands' },
];
export const PLAYER_COUNTS = [2, 3, 4, 5, 6] as const;

export const randomSeed = (): string => String(Math.floor(Math.random() * 2147483646) + 1);
/** How many opponents have to be chosen. */
export const slotCount = (c: Pick<GameSetupConfig, 'playerCount' | 'spectatorMode'>): number =>
  c.spectatorMode ? c.playerCount : c.playerCount - 1;

const KEY = 'dicewars_preferences';
const endless = (p: CustomAIPreset | null): CustomAIPreset | null =>
  p && { ...p, maxAttacksPerTurn: p.maxAttacksPerTurn < 0 ? Infinity : p.maxAttacksPerTurn };
/** The options of the last match, without its seed. */
export function loadSetup(): GameSetupConfig {
  const c = loadPreferences();
  // the shared code writes this one down but does not read it back
  try {
    const raw = JSON.parse(getStorage().getItem(KEY) ?? '{}') as { alliances?: unknown };
    c.alliances = raw?.alliances !== false;
  } catch {
    c.alliances = true;
  }
  c.customAIConfigs = Array.from({ length: 6 }, (_, i) => endless(c.customAIConfigs?.[i] ?? null));
  c.aiPersonalities = Array.from({ length: 6 }, (_, i) => c.aiPersonalities[i] ?? 'random');
  return c;
}
export function saveSetup(c: GameSetupConfig): void {
  // JSON knows no infinity, and the shared code accepts at most five characters
  savePreferences({
    ...c,
    mapSeed: null,
    aiPersonalities: c.aiPersonalities.slice(0, 5),
    customAIConfigs: c.customAIConfigs
      ?.slice(0, 5)
      .map((p) => p && { ...p, maxAttacksPerTurn: Number.isFinite(p.maxAttacksPerTurn) ? p.maxAttacksPerTurn : -1 }),
  });
}

/** What the match gets: one character for each opponent and always a seed, so the land is the one that was shown. */
export function matchConfig(c: GameSetupConfig): GameSetupConfig {
  const slots = slotCount(c);
  return {
    ...c,
    mapSeed: c.mapSeed || randomSeed(),
    aiPersonalities: c.aiPersonalities.slice(0, slots),
    customAIConfigs: c.customAIConfigs?.slice(0, slots),
  };
}
/** Straight into a match with the options of the last one. */
export const quickMatch = (): GameSetupConfig => matchConfig({ ...loadSetup(), mapSeed: null });

/** What the server is asked for. Chair 1 belongs to the one who asks. The server takes "random" for "balanced", so chance decides here. */
export function roomRequest(
  c: GameSetupConfig,
  seats: readonly Seat[],
  name: string,
  password?: string,
  chance: () => number = Math.random,
): CreateGameRequest {
  return {
    name,
    maxPlayers: c.playerCount,
    ...(password && { password }),
    aiSlots: seats
      .slice(0, c.playerCount - 1)
      .flatMap((s, i) =>
        s === 'open' ? [] : [{ slot: i + 1, personality: s === 'random' ? getRandomPersonality({ next: chance }) : s }],
      ),
    config: {
      playerCount: c.playerCount,
      territoryCount: c.territoryCount,
      mapShape: c.mapShape,
      gridType: 'square',
      speed: 'normal',
      powerUps: c.powerUps,
      fogOfWar: c.fogOfWar,
      alliances: c.alliances ?? true,
    },
  };
}
export const isPersonality = (c: Character): c is PersonalityType => c !== 'random' && c !== 'custom';
export const NEW_CHARACTER: CustomAIPreset = {
  name: 'Custom',
  minAdvantage: 1,
  maxAttacksPerTurn: Infinity,
  connectivityBonus: 0,
};
