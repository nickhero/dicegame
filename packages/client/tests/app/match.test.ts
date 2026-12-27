import { describe, expect, it } from 'vitest';
import {
  assignTerritories,
  DEFAULT_SETUP,
  generateMap,
  getRandomPersonality,
  SeededRandom,
  type GameSetupConfig,
} from '@dicewars/shared';
import { createLocalMatch, seedFrom } from '../../src/app/match';

const config = (change: Partial<GameSetupConfig> = {}): GameSetupConfig => ({
  ...DEFAULT_SETUP,
  aiPersonalities: [...DEFAULT_SETUP.aiPersonalities],
  mapSeed: '4711',
  ...change,
});
const land = (c: GameSetupConfig) =>
  createLocalMatch(c).state.territories.map((t) => ({ cells: t.cells, owner: t.owner, dice: t.dice }));

describe('seedFrom', () => {
  it('takes numbers as they are and hashes words', () => {
    expect(seedFrom('123')).toBe(123);
    expect(seedFrom('dragon')).toBe(seedFrom('dragon'));
    expect(seedFrom('dragon')).not.toBe(seedFrom('dragoon'));
    for (const s of ['-5', '0', 'x', ' ']) expect(seedFrom(s)).toBeGreaterThan(0);
  });
  it('has a new seed when none is given', () => {
    expect(seedFrom(null)).toBeGreaterThan(1e12);
  });
});

describe('createLocalMatch', () => {
  it('gives the same match for the same seed, down to the next random number', () => {
    const a = createLocalMatch(config()),
      b = createLocalMatch(config());
    expect(a.state).toEqual(b.state);
    expect(a.rng.next()).toBe(b.rng.next());
    expect(land(config({ mapSeed: '4712' }))).not.toEqual(land(config()));
  });

  it('draws land, then characters, then owners and dice', () => {
    const rng = new SeededRandom(4711),
      { territories } = generateMap(28, rng, 'square', 'rectangle');
    const characters = [1, 2, 3].map(() => getRandomPersonality(rng));
    assignTerritories(territories, 4, rng);
    const m = createLocalMatch(config());
    expect(m.players.slice(1).map((p) => p.personality)).toEqual(characters);
    expect(m.state.territories.map((t) => [t.owner, t.dice])).toEqual(territories.map((t) => [t.owner, t.dice]));
    expect(m.rng.next()).toBe(rng.next());
  });

  it('keeps the shape of the land when only the players change', () => {
    const cells = (c: GameSetupConfig) => land(c).map((t) => t.cells);
    expect(cells(config({ playerCount: 2 }))).toEqual(cells(config({ playerCount: 6 })));
  });

  it('seats one person and gives the opponents their characters', () => {
    const { players, localPlayer } = createLocalMatch(
      config({ playerCount: 3, aiPersonalities: ['turtle', 'reckless'] }),
    );
    expect(players.map((p) => [p.name, p.isHuman, p.personality])).toEqual([
      ['Player', true, null],
      ['AI Red', false, 'turtle'],
      ['AI Green', false, 'reckless'],
    ]);
    expect(localPlayer).toBe(0);
  });

  it('has only computers when watching', () => {
    const { players } = createLocalMatch(
      config({ playerCount: 6, spectatorMode: true, aiPersonalities: ['cautious'] }),
    );
    expect(players.every((p) => !p.isHuman && p.personality)).toBe(true);
    expect(players[0]).toMatchObject({ name: 'AI Blue', personality: 'cautious' });
    expect(players[5].name).toBe('AI Cyan');
  });

  it('uses the custom character of a seat, and a random one when it is missing', () => {
    const custom = { name: 'Iron', minAdvantage: 3, maxAttacksPerTurn: Infinity, connectivityBonus: 2 };
    const { players } = createLocalMatch(
      config({ playerCount: 3, aiPersonalities: ['custom', 'custom'], customAIConfigs: [custom, null] }),
    );
    expect(players[1].customPersonalityConfig).toMatchObject({
      label: 'Iron',
      minAdvantage: 3,
      maxAttacksPerTurn: Infinity,
      connectivityBonus: 2,
    });
    expect(players[2].customPersonalityConfig).toBeUndefined();
  });

  it('switches power-ups and alliances', () => {
    const on = createLocalMatch(config({ powerUps: true })).state,
      off = createLocalMatch(config({ alliances: false })).state;
    expect(on.powerUpsEnabled).toBe(true);
    expect(on.allianceState).toBeDefined();
    expect(off.powerUpsEnabled).toBeUndefined();
    expect(off.allianceState).toBeUndefined();
  });
});
