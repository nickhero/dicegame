import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { playedMatch } from '../../src/dev/screens';
import { replayScreen } from '../../src/ui/screens/replay';
import { battleOf } from '../../src/ui/screens/replay/stage';
import { Timeline } from '../../src/ui/screens/replay/timeline';
import { buttonOf, fakeApp, flush, show } from './fakes';

let match: Awaited<ReturnType<typeof playedMatch>>;
beforeAll(async () => {
  match = await playedMatch(new URLSearchParams('players=3&lands=15&seed=5'));
  match.recording.initialState.players[1].name = '<b>Bo</b>';
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});
const open = async (over: Partial<Parameters<typeof replayScreen>[1]> = {}) => {
  const f = fakeApp(),
    s = await show(replayScreen(f.app, { recording: match.recording, ...over }));
  await flush();
  return {
    f,
    s,
    press: (key: string) => s.key!(new KeyboardEvent('keydown', { key })),
    status: () => s.el.querySelector('.tp-status')!.textContent,
    place: () => Number(s.el.querySelector('.tp-scrub')!.getAttribute('aria-valuenow')),
  };
};
const run = async (ms: number) => {
  for (let t = 0; t < ms; t += 50) {
    vi.advanceTimersByTime(50);
    await flush();
  }
};

describe('replay', () => {
  it('opens the board of the first turn and waits', async () => {
    const { f, s, status, place } = await open();
    expect(f.world.open).toHaveBeenCalled();
    expect(status()).toMatch(/^Ready to replay \d+ turns$/);
    expect(place()).toBe(0);
    expect(s.el.querySelectorAll('.hud-row')).toHaveLength(3);
    expect(s.el.querySelector('.hud-roster')!.textContent).toContain('<b>Bo</b>');
    s.leave!();
  });

  it('plays recorded fights with the dice that were thrown, and shows the state after them', async () => {
    const { f, s, press, place } = await open(),
      t = new Timeline(match.recording),
      first = t.steps.findIndex((x) => x.action.type === 'attack');
    expect(press(' ')).toBe(true);
    await run(3000);
    expect(f.world.battle).toHaveBeenCalled();
    const [battle, options] = f.world.battle.mock.calls[0] as unknown as [
      ReturnType<typeof battleOf>,
      { speed: number; spotlight: boolean },
    ];
    expect(battle).toEqual(battleOf(t.steps[first].action as never));
    expect(options).toMatchObject({ speed: 1, spotlight: false });
    press(' ');
    await run(500);
    const at = place();
    expect(at).toBeGreaterThan(first);
    await run(3000);
    expect(place()).toBe(at);
    s.leave!();
  });

  it('steps, jumps from turn to turn and to both ends without a fight', async () => {
    const { f, press, place, status, s } = await open();
    press('ArrowRight');
    await run(100);
    expect(place()).toBe(1);
    press('ArrowLeft');
    expect(place()).toBe(0);
    f.world.battle.mockClear();
    press('ArrowUp');
    expect(place()).toBeGreaterThan(1);
    press('ArrowDown');
    expect(place()).toBe(0);
    press('End');
    expect(status()).toBe('Replay complete!');
    expect(f.world.battle).not.toHaveBeenCalled();
    expect(f.world.sync).toHaveBeenLastCalledWith(expect.objectContaining({ winner: match.winner }), undefined, true);
    expect(buttonOf(s.el, 'Next step (Right)').disabled).toBe(true);
    press('Home');
    expect(place()).toBe(0);
    s.leave!();
  });

  it('tells the chronicle again after a jump, names as text', async () => {
    const { s, press } = await open();
    press('End');
    await run(200);
    const lines = s.el.querySelector('.hud-log-list')!;
    expect(lines.childElementCount).toBeGreaterThan(20);
    expect(lines.textContent).toContain('eliminated');
    expect(lines.textContent).not.toMatch(/\bT\d+\b/);
    expect(lines.querySelector('b')).toBeNull();
    press('Home');
    await run(200);
    expect(lines.childElementCount).toBe(1);
    expect(lines.textContent).toMatch(/^Turn 1/);
    s.leave!();
  });

  it('shows only results at the third speed', async () => {
    const { f, press, status, s } = await open();
    press('3');
    press(' ');
    await run(60000);
    expect(f.world.battle).not.toHaveBeenCalled();
    expect(status()).toBe('Replay complete!');
    s.leave!();
  });

  it('leads back to where it came from and stops', async () => {
    const a = await open();
    a.press(' ');
    a.press('Escape');
    expect(a.f.go).toHaveBeenCalledWith('menu', {}, { wipe: true });
    a.s.leave!();
    a.f.world.battle.mockClear();
    await run(3000);
    expect(a.f.world.battle).not.toHaveBeenCalled();
    const b = await open({ from: 'history', back: { tab: 'online', fromLobby: true } });
    b.press('Escape');
    expect(b.f.go).toHaveBeenCalledWith('history', { tab: 'online', fromLobby: true }, { wipe: true });
    b.s.leave!();
  });

  it('says so when the recording cannot be read', async () => {
    const { f, s } = await open({ recording: { turns: [] } as never });
    expect(s.el.textContent).toContain('cannot be read');
    buttonOf(s.el, 'Back').click();
    expect(f.go).toHaveBeenCalledWith('menu', {}, { wipe: true });
    expect(f.world.open).not.toHaveBeenCalled();
  });
});
