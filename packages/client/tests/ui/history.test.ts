import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadHistory, saveMatch, setStorageAdapter } from '@dicewars/shared';
import { playedMatch } from '../../src/dev/screens';
import { AuthExpiredError } from '../../src/network/LobbyClient';
import { closeAllDialogs } from '../../src/ui/kit';
import { historyScreen } from '../../src/ui/screens/history';
import { buttonOf, fakeApp, flush, show } from './fakes';

let match: Awaited<ReturnType<typeof playedMatch>>;
beforeAll(async () => {
  setStorageAdapter(localStorage);
  match = await playedMatch(new URLSearchParams('players=3&lands=15&seed=5'));
});
beforeEach(() => localStorage.clear());
afterEach(() => closeAllDialogs());
const save = (n: number) => {
  for (let i = 0; i < n; i++) saveMatch({ ...match.recording, winnerName: `<b>W${i}</b>` }, match.stats);
};
const open = async (data: Parameters<typeof historyScreen>[1] = {}, f = fakeApp()) => {
  const s = await show(historyScreen(f.app, data));
  await flush();
  return {
    f,
    s,
    rows: () => [...s.el.querySelectorAll('tbody tr')],
    tab: async (name: string) => {
      buttonOf(s.el, name).click();
      await flush();
    },
  };
};
const online = (id: number, over = {}) => ({
  id: `m${id}`,
  createdAt: '2026-01-01T10:00:00Z',
  playerCount: 3,
  turnCount: 12,
  winnerIndex: 0,
  userWon: id % 2 === 0,
  userPlayerIndex: 1,
  ...over,
});
const key = (k: string) => new KeyboardEvent('keydown', { key: k });

describe('history: matches on this computer', () => {
  it('shows seven to a page and turns pages with buttons and arrow keys', async () => {
    save(9);
    const { s, rows } = await open();
    expect(rows()).toHaveLength(7);
    expect(s.el.textContent).toContain('Page 1 / 2');
    expect(rows()[0].textContent).toContain('<b>W8</b>');
    expect(rows()[0].querySelector('b')).toBeNull();
    s.key!(key('ArrowRight'));
    expect(rows()).toHaveLength(2);
    expect(s.key!(key('ArrowRight'))).toBe(false);
    buttonOf(s.el, 'Previous page').click();
    expect(rows()).toHaveLength(7);
  });
  it('opens the replay, deletes one match and forgets all after a question', async () => {
    save(8);
    const { f, s, rows } = await open();
    buttonOf(rows()[0], 'Replay').click();
    expect(f.go).toHaveBeenCalledWith(
      'replay',
      expect.objectContaining({ from: 'history', back: { fromLobby: undefined, tab: 'local' } }),
      { wipe: true },
    );
    s.key!(key('ArrowRight'));
    buttonOf(rows()[0], 'Delete this match').click();
    expect(loadHistory()).toHaveLength(7);
    expect(rows()).toHaveLength(7);
    buttonOf(s.el, 'Clear All').click();
    await flush();
    expect(loadHistory()).toHaveLength(7);
    buttonOf(document.querySelector('.dw-dialog')!, 'Clear All').click();
    await flush();
    expect(loadHistory()).toHaveLength(0);
    expect(s.el.textContent).toContain('No local matches found. Play a game first!');
    expect(buttonOf(s.el, 'Clear All').hidden).toBe(true);
  });
  it('says so when a recording cannot be shown', async () => {
    saveMatch({ ...match.recording, turns: [] }, match.stats);
    const { f, rows } = await open();
    buttonOf(rows()[0], 'Replay').click();
    expect(f.go).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('There is no replay of this match');
  });
});

describe('history: the server', () => {
  it('shows online matches from the point of view of the player, page by page', async () => {
    const f = fakeApp();
    f.lobby.getMatchHistory.mockImplementation(async (_l, offset) =>
      offset ? [online(9, { turnCount: null })] : Array.from({ length: 8 }, (_, i) => online(i)),
    );
    const { s, rows } = await open({ fromLobby: true }, f);
    expect(rows()).toHaveLength(7);
    expect(rows()[0].textContent).toContain('Victory');
    expect(rows()[1].textContent).toContain('Defeat');
    expect(rows()[0].textContent).toContain('3 Players (Slot 2)');
    buttonOf(s.el, 'Next page').click();
    await flush();
    expect(f.lobby.getMatchHistory).toHaveBeenLastCalledWith(8, 7);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('-');
    expect(buttonOf(s.el, 'Next page').disabled).toBe(true);
    s.key!(key('Escape'));
    expect(f.go).toHaveBeenCalledWith('lobby', {});
  });
  it('fetches the replay, deletes, and tells when that fails', async () => {
    const f = fakeApp();
    f.lobby.getMatchHistory.mockResolvedValue([online(1)]);
    const { rows } = await open({ tab: 'online' }, f);
    f.lobby.getMatchDetails.mockResolvedValue({ recording: match.recording });
    buttonOf(rows()[0], 'Replay').click();
    await flush();
    expect(f.go).toHaveBeenCalledWith(
      'replay',
      expect.objectContaining({ recording: match.recording, from: 'history' }),
      { wipe: true },
    );
    f.lobby.deleteMatch.mockRejectedValueOnce(new Error());
    buttonOf(rows()[0], 'Delete this match').click();
    await flush();
    expect(document.body.textContent).toContain('Failed to delete match');
    expect(rows()).toHaveLength(1);
    f.lobby.getMatchHistory.mockResolvedValue([]);
    buttonOf(rows()[0], 'Delete this match').click();
    await flush();
    expect(f.lobby.deleteMatch).toHaveBeenLastCalledWith('m1');
    expect(document.body.textContent).toContain('No online matches recorded yet.');
  });
  it('asks to sign in, offers another try, and leads to the login when the session is over', async () => {
    const out = await open({ tab: 'online' }, fakeApp({ loggedIn: false }));
    expect(out.s.el.textContent).toContain('Sign in with an account or guest');
    buttonOf(out.s.el, 'Sign In / Register').click();
    expect(out.f.go).toHaveBeenCalledWith('login', {});
    const f = fakeApp();
    f.lobby.getMatchHistory.mockRejectedValueOnce(new Error());
    const { s } = await open({ tab: 'online' }, f);
    expect(s.el.textContent).toContain('Failed to load online matches. Server may be unavailable.');
    f.lobby.getMatchHistory.mockRejectedValueOnce(new AuthExpiredError());
    buttonOf(s.el, 'Retry').click();
    await flush();
    expect(f.go).toHaveBeenCalledWith('login', { message: 'Session expired, please log in again' });
  });
  it('shows statistics and the leaderboard with the own place', async () => {
    const f = fakeApp();
    f.lobby.getLeaderboard.mockResolvedValue([
      { userId: 'x', displayName: '<b>Bo</b>', wins: 9, totalGames: 10, winRate: 90 },
      { userId: 'me', displayName: 'Ada', wins: 4, totalGames: 10, winRate: 40 },
    ]);
    const { s, rows, tab } = await open({ tab: 'statistics' }, f);
    expect(s.el.querySelector('.record')!.textContent).toContain('40%');
    expect(s.el.querySelector('.record')!.textContent).toContain('10Games Played');
    await tab('Leaderboard');
    expect(rows()[0].textContent).toContain('<b>Bo</b>');
    expect(rows()[1].classList.contains('mine')).toBe(true);
    expect(rows()[0].classList.contains('mine')).toBe(false);
  });
  it('drops an answer that comes after the tab was changed', async () => {
    const f = fakeApp();
    let answer!: (x: unknown[]) => void;
    f.lobby.getMatchHistory.mockReturnValue(new Promise((r) => (answer = r)));
    const { s, tab } = await open({ tab: 'online' }, f);
    await tab('Achievements');
    answer([online(1)]);
    await flush();
    expect(s.el.querySelector('.honours')).not.toBeNull();
    expect(s.el.querySelector('.ledger')).toBeNull();
  });
});

it('shows which achievements are unlocked', async () => {
  localStorage.setItem(
    'dicewars_achievements',
    JSON.stringify([{ id: 'first_blood', unlockedAt: '2026-01-01T10:00:00Z' }]),
  );
  const { s } = await open({ tab: 'achievements' });
  expect(s.el.textContent).toContain('1 / 12 unlocked');
  expect(s.el.querySelectorAll('.honour.locked')).toHaveLength(11);
  expect(s.el.querySelector('.honour:not(.locked)')!.textContent).toContain('First Blood');
});
