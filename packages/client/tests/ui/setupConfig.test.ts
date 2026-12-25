import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALL_PERSONALITY_TYPES,
  DEFAULT_SETUP,
  generateMap,
  SeededRandom,
  setStorageAdapter,
  type GameSetupConfig,
  type GameState,
} from '@dicewars/shared';
import { createLocalMatch } from '../../src/app/match';
import {
  loadSetup,
  matchConfig,
  NEW_CHARACTER,
  PLAYER_COUNTS,
  quickMatch,
  roomRequest,
  saveSetup,
  SHAPES,
  SIZES,
  slotCount,
} from '../../src/ui/screens/setup/config';
import { inWords } from '../../src/ui/screens/setup/editor';
import { boardKey, Preview } from '../../src/ui/screens/setup/preview';
import { landTitle } from '../../src/ui/screens/setup/title';
import { fakeApp } from './fakes';

const draft = (over: Partial<GameSetupConfig> = {}): GameSetupConfig => ({
  ...DEFAULT_SETUP,
  aiPersonalities: Array.from({ length: 6 }, () => 'random' as const),
  customAIConfigs: Array.from({ length: 6 }, () => null),
  ...over,
});
beforeEach(() => {
  localStorage.clear();
  setStorageAdapter({
    getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(k, v),
    removeItem: (k) => localStorage.removeItem(k),
  });
});

describe('kept options', () => {
  it('come back as they were, but never the seed', () => {
    const own = { ...NEW_CHARACTER, name: 'Old Grumbler', connectivityBonus: 3 };
    saveSetup(
      draft({
        mapSeed: '99',
        playerCount: 6,
        territoryCount: 42,
        mapShape: 'islands',
        fogOfWar: true,
        powerUps: true,
        alliances: false,
        spectatorMode: true,
        speed: 'fast',
        undoEnabled: false,
        aiPersonalities: ['custom', 'random', 'turtle', 'random', 'random', 'random'],
        customAIConfigs: [own, null, null, null, null, null],
      }),
    );
    const c = loadSetup();
    expect(c).toMatchObject({
      mapSeed: null,
      playerCount: 6,
      territoryCount: 42,
      mapShape: 'islands',
      fogOfWar: true,
      powerUps: true,
      alliances: false,
      spectatorMode: true,
      speed: 'fast',
      undoEnabled: false,
    });
    expect(c.aiPersonalities).toEqual(['custom', 'random', 'turtle', 'random', 'random', 'random']);
    expect(c.customAIConfigs![0]).toEqual(own);
    expect(c.customAIConfigs).toHaveLength(6);
  });
  it('are the usual ones at first, and when the browser holds nonsense', () => {
    expect(loadSetup()).toMatchObject({ playerCount: DEFAULT_SETUP.playerCount, alliances: true });
    localStorage.setItem('dicewars_preferences', '{broken');
    expect(loadSetup().alliances).toBe(true);
  });
});

describe('from the options to a match', () => {
  it('has one character for every opponent and always a seed', () => {
    expect(slotCount({ playerCount: 4, spectatorMode: false })).toBe(3);
    expect(slotCount({ playerCount: 4, spectatorMode: true })).toBe(4);
    expect(matchConfig(draft({ playerCount: 3, mapSeed: 'dragon' }))).toMatchObject({
      mapSeed: 'dragon',
      aiPersonalities: ['random', 'random'],
    });
    expect(Number(quickMatch().mapSeed)).toBeGreaterThan(0);
  });
  it('works for every size, shape and number of players that can be chosen', () => {
    for (const { value: territoryCount } of SIZES)
      for (const { value: mapShape } of SHAPES)
        for (const playerCount of [PLAYER_COUNTS[0], PLAYER_COUNTS[4]]) {
          const { state } = createLocalMatch(
            matchConfig(draft({ territoryCount, mapShape, playerCount, mapSeed: '7' })),
          );
          expect(new Set(state.territories.map((t) => t.owner)).size).toBe(playerCount);
        }
  });
  it('the preview and the match are the same land', () => {
    const c = draft({ mapSeed: '4711', playerCount: 5 });
    expect(createLocalMatch(matchConfig(c)).state.territories).toEqual(createLocalMatch(c).state.territories);
    expect(boardKey(c)).not.toBe(boardKey({ ...c, playerCount: 4 }));
    expect(boardKey(c)).toBe(boardKey({ ...c, speed: 'instant' }));
  });
  it('the preview does not show more than the first turn will when there is fog', async () => {
    const f = fakeApp(),
      app = Object.assign(f.app, { fade: async () => {} }),
      preview = new Preview(app, () => {});
    Object.assign(f.world, { atmosphere: { moodOfTurn: () => 'day' } });
    const shown = async (over: Partial<GameSetupConfig>) => {
      preview.show(draft({ mapSeed: '4711', playerCount: 6, territoryCount: 42, ...over }));
      await preview.settle();
    };
    await shown({ fogOfWar: true });
    const [state, , seen] = f.world.open.mock.calls[0] as unknown as [GameState, unknown, Set<number>];
    expect(seen.size).toBeLessThan(42);
    for (const t of state.territories) if (t.owner === 0) expect(seen.has(t.id)).toBe(true);
    await shown({ fogOfWar: false });
    expect(f.world.sync.mock.calls.slice(-1)[0][1]).toBeUndefined();
    await shown({ fogOfWar: true, spectatorMode: true });
    expect(f.world.sync.mock.calls.slice(-1)[0][1]).toBeUndefined();
    preview.stop();
  });
});

describe('an online table', () => {
  it('sends the chairs taken by computers, counted from the second', () => {
    const r = roomRequest(
      draft({ playerCount: 4, fogOfWar: true }),
      ['open', 'turtle', 'random', 'aggressive'],
      'Iron Coast',
      'pw',
      () => 0,
    );
    expect(r).toMatchObject({
      name: 'Iron Coast',
      maxPlayers: 4,
      password: 'pw',
      config: { playerCount: 4, fogOfWar: true, speed: 'normal', gridType: 'square' },
    });
    expect(r.aiSlots).toHaveLength(2);
    expect(r.aiSlots![0]).toEqual({ slot: 2, personality: 'turtle' });
    expect(r.aiSlots![1].slot).toBe(3);
    expect(ALL_PERSONALITY_TYPES).toContain(r.aiSlots![1].personality);
    expect(roomRequest(draft(), [], 'Open')).not.toHaveProperty('password');
  });
});

describe('words', () => {
  it('describe a character', () => {
    expect(inWords(NEW_CHARACTER)).toBe('Attacks with at least 1 more die than the defender, as often as it likes.');
    expect(inWords({ name: 'x', minAdvantage: -2, maxAttacksPerTurn: 1, connectivityBonus: 4 })).toBe(
      'Attacks with up to 2 dice fewer than the defender, 1 time a turn at most, and loves to join its lands.',
    );
  });
  it('name a land, always the same way', () => {
    const land = (seed: number) => generateMap(20, new SeededRandom(seed), 'square', 'islands').territories;
    expect(landTitle('islands', land(3))).toBe(landTitle('islands', land(3)));
    expect(landTitle('islands', land(3))).toMatch(/^The (Isles|Skerries|Archipelago) of \S+/);
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => landTitle('islands', land(s)))).size).toBeGreaterThan(5);
  });
});
