import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Routes } from '../../src/app/routes';
import { playedMatch } from '../../src/dev/screens';
import { gameOverScreen } from '../../src/ui/screens/gameOver';
import { landHistory } from '../../src/ui/screens/gameOver/landHistory';
import { bandsOf, momentAt } from '../../src/ui/screens/gameOver/landPicture';
import { setKitAudio } from '../../src/ui/kit';
import { buttonOf, fakeApp, show } from './fakes';

let match: Awaited<ReturnType<typeof playedMatch>>;
beforeAll(async () => {
  match = await playedMatch(new URLSearchParams('players=3&lands=15&seed=5'));
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  windowOf(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const data = (over: Partial<Routes['gameOver']> = {}): Routes['gameOver'] => ({
  winnerName: match.name,
  winnerIndex: match.winner,
  isVictory: true,
  spectatorMode: false,
  stats: match.stats,
  playerNames: match.playerNames,
  recording: match.recording,
  newAchievements: [],
  config: match.config,
  ...over,
});
/** A window that is large or small, and can change. */
const windowOf = (wide: boolean) => {
  const heard = new Set<() => void>(),
    q = {
      matches: wide,
      addEventListener: (_: string, f: () => void) => heard.add(f),
      removeEventListener: (_: string, f: () => void) => heard.delete(f),
    };
  vi.stubGlobal('matchMedia', () => q);
  return {
    heard,
    resize: (to: boolean) => {
      q.matches = to;
      heard.forEach((f) => f());
    },
  };
};
const open = async (over: Partial<Routes['gameOver']> = {}) => {
  const f = fakeApp();
  setKitAudio(f.app.audio);
  const s = await show(gameOverScreen(f.app, data(over)));
  return { f, s, verdict: s.el.querySelector('h1')!.getAttribute('aria-label') };
};

describe('result', () => {
  it('mourns in the colours of the player who lost, not of the winner', async () => {
    const { f } = await open({ isVictory: false, localPlayer: 2 });
    expect(f.world.backdrop).toHaveBeenCalledWith('defeat', 2);
  });
  it.each([
    ['a victory', { isVictory: true }, 'Victory!', 'victory'],
    ['a defeat', { isVictory: false }, 'Defeat', 'defeat'],
    ['a match that was only watched', { isVictory: false, spectatorMode: true }, 'Game Over', 'victory'],
  ] as const)(
    'shows %s with its scene in the colours of the winner, its music and its fanfare',
    async (_, over, verdict, scene) => {
      const { f, verdict: said } = await open(over);
      expect(said).toBe(verdict);
      expect(f.world.backdrop).toHaveBeenCalledOnce();
      expect(f.world.backdrop).toHaveBeenCalledWith(scene, match.winner);
      expect(f.audio.setScene).toHaveBeenCalledWith(scene);
      expect(f.audio.play.mock.calls.filter(([c]) => String(c).startsWith('game.'))).toEqual([[`game.${scene}`]]);
    },
  );

  it('leaves the scene to the verdict before it tells the story', async () => {
    windowOf(true);
    const { s } = await open(),
      body = s.el.querySelector<HTMLElement>('.result-body')!;
    vi.advanceTimersByTime(2400);
    expect(body.hidden).toBe(true);
    expect(s.el.querySelector('.settled')).toBeNull();
    vi.advanceTimersByTime(200);
    expect(body.hidden).toBe(false);
    expect(s.el.querySelector('.settled')).not.toBeNull();
  });

  it('has one panel with tabs in a large window and everything side by side in a small one', async () => {
    const w = windowOf(true),
      { s } = await open(),
      has = (q: string) => !!s.el.querySelector(q);
    s.key!(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(has('.wide .result-book')).toBe(true);
    expect(has('.land-chart')).toBe(true);
    expect(has('.result-table')).toBe(false);
    buttonOf(s.el, 'The Rulers').click();
    expect(has('.land-chart')).toBe(false);
    expect(s.el.querySelectorAll('.result-table.shown tbody tr')).toHaveLength(3);
    expect(s.el.querySelector('.result-facts')!.textContent).toContain(`${match.stats.totalBattles}battles`);
    w.resize(false);
    expect(has('.wide')).toBe(false);
    expect(has('.result-tabs')).toBe(false);
    expect(has('.land-chart')).toBe(true);
    expect(has('.result-table')).toBe(true);
    w.resize(true);
    expect(has('.land-chart')).toBe(false);
    expect(has('.result-table')).toBe(true);
    s.leave!();
    expect(w.heard.size).toBe(0);
  });
  it('needs no tabs when there is only one thing to show', async () => {
    windowOf(true);
    const { s } = await open({ stats: undefined });
    expect(s.el.querySelector('.land-chart')).not.toBeNull();
    expect(s.el.querySelector('.result-tabs')).toBeNull();
    expect(s.el.querySelector('.result-facts')).toBeNull();
  });

  it('shows every value of every player once the ceremony is over, at once if somebody clicks', async () => {
    const { s } = await open({
        playerNames: ['<b>Ada</b>', 'Marlow', 'Odessa'],
        stats: { ...match.stats, biggestUpset: { attackerDice: 2, defenderDice: 7, winnerId: 0 } },
      }),
      body = s.el.querySelector<HTMLElement>('.result-body')!;
    expect(body.hidden).toBe(true);
    s.el.querySelector('.result')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(body.hidden).toBe(false);
    const rows = [...s.el.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('<b>Ada</b>');
    expect(rows[0].querySelector('th b')).toBeNull();
    match.stats.perPlayer.forEach((p, id) =>
      expect([...rows[id].querySelectorAll('td b')].map((b) => Number(b.textContent))).toEqual([
        p.attacksInitiated,
        p.attacksWon,
        p.attacksLost,
        p.maxTerritories,
      ]),
    );
    expect(s.el.querySelector('.result-facts')!.textContent).toBe(
      `${match.stats.turnCount}turns${match.stats.totalBattles}battles2v7Biggest upset`,
    );
    expect(s.el.querySelector<HTMLElement>('.result-upset')!.title).toBe(
      '<b>Ada</b> won a battle with 2 dice against 7',
    );
  });

  it('unlocks achievements one after the other, each with its sound', async () => {
    const two = [
        { id: 'a', name: 'First Blood', emoji: '🗡️', description: 'Eliminate a player' },
        { id: 'b', name: 'On a Roll', emoji: '🔥', description: 'Win 5 battles in a row' },
      ],
      { s } = await open({ newAchievements: two }),
      shown = () => s.el.querySelector('.award-stage')!.textContent!;
    expect(shown()).toBe('');
    vi.advanceTimersByTime(3800);
    expect(shown()).toContain('First Blood');
    expect(s.el.querySelectorAll('.award.won')).toHaveLength(0);
    vi.advanceTimersByTime(1900);
    expect(shown()).toContain('On a Roll');
    expect(s.el.querySelectorAll('.award.won')).toHaveLength(1);
    vi.advanceTimersByTime(3000);
    expect(shown()).toBe('');
    expect(s.el.querySelectorAll('.award.won')).toHaveLength(2);
    expect(s.el.querySelector('.award-shelf')!.textContent).toContain('Achievements Unlocked!');
  });

  it('is quicker with many achievements', async () => {
    const { s } = await open({
      newAchievements: Array.from({ length: 5 }, (_, i) => ({
        id: `a${i}`,
        name: `Deed ${i}`,
        emoji: '🔥',
        description: 'Done',
      })),
    });
    vi.advanceTimersByTime(3700 + 5 * 1250 + 300);
    expect(s.el.querySelectorAll('.award.won')).toHaveLength(5);
    expect(s.el.querySelector('.award-stage')!.textContent).toBe('');
  });

  it('plays again with the same rules on another land', async () => {
    const { f, s } = await open();
    buttonOf(s.el, 'Play Again').click();
    expect(f.go).toHaveBeenCalledWith('game', { config: { ...match.config, mapSeed: null } }, { wipe: true });
  });
  it('leads to the replay and to the menu, online to the lobby', async () => {
    const { f, s } = await open({ online: true, config: undefined });
    expect(s.el.textContent).not.toContain('Play Again');
    buttonOf(s.el, 'Watch Replay').click();
    expect(f.go).toHaveBeenLastCalledWith('replay', { recording: match.recording, from: 'menu' }, { wipe: true });
    buttonOf(s.el, 'Back to Lobby').click();
    expect(f.go).toHaveBeenLastCalledWith('lobby', {}, { wipe: true });
    s.key!(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(f.go).toHaveBeenLastCalledWith('menu', {}, { wipe: true });
  });
  it('gets by without statistics and recording', async () => {
    const { s } = await open({ stats: undefined, recording: undefined });
    vi.advanceTimersByTime(9000);
    expect(s.el.querySelector('.result-body')).toBeNull();
    expect(s.el.textContent).not.toContain('Watch Replay');
    expect(s.el.textContent).toContain(`Winner: ${match.name}`);
    s.leave!();
  });
  it('exports the log as a text file', async () => {
    const { s } = await open(),
      url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x'),
      files: string[] = [],
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        files.push(this.download);
      });
    buttonOf(s.el, 'Export Log').click();
    expect(files[0]).toMatch(/^dicewars-log-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.txt$/);
    expect(await (url.mock.calls[0][0] as Blob).text()).toContain('=== DiceWars Game Log ===');
    url.mockRestore();
    click.mockRestore();
  });
});

describe('land over time', () => {
  it('begins and ends as the match did, from the recording or the statistics', () => {
    for (const past of [landHistory(match.recording, undefined)!, landHistory(undefined, match.stats)!])
      for (const c of past.counts) expect(c.reduce((a, b) => a + b)).toBe(15);
    const { counts, rounds } = landHistory(match.recording, undefined)!;
    expect(counts[counts.length - 1][match.winner]).toBe(15);
    expect(rounds![0]).toBe(1);
    expect(landHistory(undefined, undefined)).toBeNull();
  });
  it('fills the whole height, whatever the shares', () => {
    for (const c of [
      [1, 2, 4],
      [0, 7, 0],
      [5, 5, 5],
      [13, 1, 1],
    ]) {
      const b = bandsOf(c, 23);
      expect(b.reduce((n, x) => n + x.size, 0)).toBe(23);
      b.forEach((x, i) => i && expect(x.top).toBe(b[i - 1].top + b[i - 1].size));
    }
    expect(momentAt(0, 10)).toBe(0);
    expect(momentAt(1, 10)).toBe(9);
    expect(momentAt(2, 10)).toBe(9);
  });
});
