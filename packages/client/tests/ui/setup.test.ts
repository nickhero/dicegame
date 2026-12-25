import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageAdapter, type GameSetupConfig, type GameState } from '@dicewars/shared';
import type { App } from '../../src/app/app';
import { createLocalMatch } from '../../src/app/match';
import { AuthExpiredError } from '../../src/network/LobbyClient';
import { closeAllDialogs } from '../../src/ui/kit';
import { setupScreen } from '../../src/ui/screens/setup';
import { buttonOf, fakeApp, show } from './fakes';

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
async function open(multiplayer = false, o?: Parameters<typeof fakeApp>[0]) {
  const f = fakeApp(o),
    createGame = vi.fn(async (_r: unknown): Promise<unknown> => ({ id: 'g1', name: 'Iron Coast' })),
    order: string[] = [];
  Object.assign(f.world, { atmosphere: { moodOfTurn: () => 'day' } });
  Object.assign(f.app, {
    fade: vi.fn(async (to: number) => {
      order.push(`fade ${to}`);
    }),
  });
  Object.assign(f.lobby, { createGame });
  f.world.open.mockImplementation(async () => {
    order.push('open');
  });
  f.world.sync.mockImplementation(() => {
    order.push('sync');
  });
  const screen = await show(setupScreen(f.app as App, { multiplayer }));
  await wait(1);
  return {
    ...f,
    screen,
    createGame,
    order,
    shown: () => (f.world.open.mock.calls.at(-1) as unknown as [GameState])[0],
    started: () => f.go.mock.calls.at(-1) as unknown as [string, { config: GameSetupConfig }],
  };
}
const pick = (el: HTMLElement, i: number, v: string) => {
  const s = el.querySelectorAll('select')[i];
  s.value = v;
  s.dispatchEvent(new Event('change'));
};

beforeEach(() => {
  vi.useFakeTimers();
  closeAllDialogs();
  localStorage.clear();
  document.documentElement.className = 'calm';
  setStorageAdapter({
    getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(k, v),
    removeItem: (k) => localStorage.removeItem(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('match setup', () => {
  it('starts the match on the land that is shown', async () => {
    const { screen, shown, started, go } = await open(),
      land = shown();
    buttonOf(screen.el, 'Begin the War').click();
    await wait(500);
    expect(started()[0]).toBe('game');
    expect(go.mock.calls.at(-1)).toHaveLength(2);
    expect(createLocalMatch(started()[1].config).state.territories).toEqual(land.territories);
  });

  it('gathers quick changes into one new land; new owners need none', async () => {
    const { screen, order } = await open();
    expect(order).toEqual(['fade 1', 'open', 'fade 0']);
    order.length = 0;
    for (const s of ['XL', 'XXL', 'Ring']) {
      buttonOf(screen.el, s).click();
      await wait(40);
    }
    expect(order).toEqual([]);
    await wait(400);
    expect(order).toEqual(['fade 1', 'open', 'fade 0']);
    order.length = 0;
    buttonOf(screen.el, /^6$/).click();
    await wait(400);
    expect(order).toEqual(['sync']);
  });

  it('hands over every option and remembers it', async () => {
    const { screen, started } = await open(),
      { el } = screen;
    for (const b of ['Islands', /^5$/, 'Fast', 'Fog of war', 'Power-ups', 'Alliances']) buttonOf(el, b).click();
    pick(el, 0, 'turtle');
    const seed = el.querySelector<HTMLInputElement>('.setup-seed input')!;
    seed.value = 'dragon';
    seed.dispatchEvent(new Event('input'));
    buttonOf(el, 'Begin the War').click();
    await wait(600);
    const { config } = started()[1];
    expect(config).toMatchObject({
      mapSeed: 'dragon',
      mapShape: 'islands',
      playerCount: 5,
      speed: 'fast',
      fogOfWar: true,
      powerUps: true,
      alliances: false,
      spectatorMode: false,
    });
    expect(config.aiPersonalities).toEqual(['turtle', 'random', 'random', 'random']);
    const again = await open();
    buttonOf(again.screen.el, 'Begin the War').click();
    await wait(600);
    expect(again.started()[1].config).toMatchObject({ mapShape: 'islands', playerCount: 5, alliances: false });
    expect(again.started()[1].config.mapSeed).not.toBe('dragon');
  });

  it('only watching gives every colour a character and takes away "take back"', async () => {
    const { screen, started } = await open(),
      rows = () => screen.el.querySelectorAll('.setup-seats select').length;
    expect(rows()).toBe(3);
    buttonOf(screen.el, 'Only watch').click();
    expect(rows()).toBe(4);
    expect(buttonOf(screen.el, 'Take back').disabled).toBe(true);
    buttonOf(screen.el, 'Begin the War').click();
    await wait(600);
    expect(started()[1].config.spectatorMode).toBe(true);
    expect(started()[1].config.aiPersonalities).toHaveLength(4);
  });

  it('shapes a character of its own', async () => {
    const { screen, started } = await open();
    pick(screen.el, 1, 'custom');
    const box = document.querySelector<HTMLElement>('.dw-dialog')!,
      [ahead] = box.querySelectorAll<HTMLInputElement>('input[type=range]'),
      name = box.querySelector<HTMLInputElement>('input:not([type=range])')!;
    ahead.value = '3';
    ahead.dispatchEvent(new Event('input'));
    name.value = 'Grumbler';
    buttonOf(box, 'Done').click();
    expect(screen.el.querySelectorAll('select')[1].selectedOptions[0].textContent).toBe('Grumbler');
    buttonOf(screen.el, 'Begin the War').click();
    await wait(600);
    expect(started()[1].config.customAIConfigs![1]).toEqual({
      name: 'Grumbler',
      minAdvantage: 3,
      maxAttacksPerTurn: Infinity,
      connectivityBonus: 0,
    });
  });

  it('Escape goes back, Enter begins', async () => {
    const { screen, go } = await open();
    (document.activeElement as HTMLElement | null)?.blur?.();
    screen.key!(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(go).toHaveBeenLastCalledWith('menu', {}, { wipe: true });
    expect(screen.key!(new KeyboardEvent('keydown', { key: 'Enter' }))).toBe(true);
    await wait(600);
    expect((go.mock.calls.at(-1) as unknown[])[0]).toBe('game');
  });
});

describe('a new online table', () => {
  it('says that the land is a sample, opens the room and goes there', async () => {
    const { screen, createGame, go } = await open(true);
    expect(screen.el.textContent).toContain('A sample');
    expect(screen.el.textContent).not.toContain('Only watch');
    pick(screen.el, 1, 'turtle');
    buttonOf(screen.el, 'Open the Table').click();
    await wait(10);
    expect(createGame.mock.calls[0][0]).toMatchObject({
      name: "Ada's table",
      maxPlayers: 4,
      aiSlots: [{ slot: 2, personality: 'turtle' }],
      config: { speed: 'normal' },
    });
    expect(go).toHaveBeenLastCalledWith(
      'waitingRoom',
      { gameId: 'g1', gameName: 'Iron Coast', isCreator: true, maxPlayers: 4 },
      { wipe: true },
    );
  });

  it('stays when the server says no, and signs out when the visit has run out', async () => {
    const { screen, createGame, go, logout } = await open(true),
      send = buttonOf(screen.el, 'Open the Table');
    createGame.mockRejectedValueOnce(new Error('Too many games'));
    send.click();
    await wait(10);
    expect(document.querySelector('.dw-toast')!.textContent).toBe('Too many games');
    expect(go).not.toHaveBeenCalled();
    expect(send.disabled).toBe(false);
    createGame.mockRejectedValueOnce(new AuthExpiredError());
    send.click();
    await wait(10);
    expect(logout).toHaveBeenCalled();
    expect(go).toHaveBeenLastCalledWith('login', {}, { wipe: true });
  });

  it('sends a stranger to the gate first', async () => {
    const { go } = await open(true, { loggedIn: false });
    expect(go).toHaveBeenLastCalledWith('login', {});
  });
});
