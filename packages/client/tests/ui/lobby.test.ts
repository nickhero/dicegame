import { afterEach, describe, expect, it } from 'vitest';
import { AuthExpiredError } from '../../src/network/LobbyClient';
import { closeAllDialogs } from '../../src/ui/kit';
import { cleanCode, lobbyScreen } from '../../src/ui/screens/lobby';
import { buttonOf, fakeApp, flush, room, show } from './fakes';

const open = async (f = fakeApp()) => {
  const s = await show(lobbyScreen(f.app, {}));
  await flush();
  return { f, s, notices: () => [...s.el.querySelectorAll<HTMLButtonElement>('.lobby-notice')] };
};
const type = (el: HTMLInputElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new Event('input'));
};
afterEach(() => closeAllDialogs());

describe('lobby', () => {
  it('shows open games with everything about them, and names as text', async () => {
    const f = fakeApp();
    f.lobby.getGames.mockResolvedValue([
      room({ name: '<img src=x onerror=alert(1)>', creatorName: '<b>Marlow</b>', playerCount: 2, hasPassword: true }),
    ]);
    const { s, notices } = await open(f);
    const text = notices()[0].textContent!;
    expect(text).toContain('<img src=x onerror=alert(1)>');
    expect(text).toContain('Host: <b>Marlow</b>');
    expect(text).toContain('Islands, 28 lands');
    expect(text).toContain('2/4');
    expect(text).toContain('Power-Ups');
    expect(s.el.querySelector('img, .lobby-notice b b')).toBeNull();
    expect(notices()[0].querySelector('.dw-icon-lock')).not.toBeNull();
    s.leave!();
  });

  it('follows live news: new, changed and closed games', async () => {
    const { f, s, notices } = await open();
    expect(s.el.textContent).toContain('No games available. Create one!');
    f.lobby.push([room(), room({ id: 'room-2', name: 'Second' })]);
    expect(notices()).toHaveLength(2);
    const first = notices()[0];
    f.lobby.push([room(), room({ id: 'room-2', name: 'Second', playerCount: 4 })]);
    expect(notices()[0]).toBe(first);
    expect(notices()[1].disabled).toBe(true);
    expect(notices()[1].textContent).toContain('Full');
    f.lobby.push([]);
    expect(notices()).toHaveLength(0);
    expect(s.el.textContent).toContain('No games available');
    s.leave!();
  });

  it('joins with a click, or tells why not', async () => {
    const f = fakeApp();
    f.lobby.getGames.mockResolvedValue([room()]);
    const { s, notices } = await open(f);
    f.lobby.joinGame.mockRejectedValueOnce(new Error('Game is full'));
    notices()[0].click();
    await flush();
    expect(s.el.textContent).toContain('Game is full');
    expect(f.go).not.toHaveBeenCalled();
    notices()[0].click();
    await flush();
    expect(f.go).toHaveBeenCalledWith('waitingRoom', { gameId: 'room-1' });
    s.leave!();
  });

  it('asks for the password and stays open while it is wrong', async () => {
    const f = fakeApp();
    f.lobby.getGames.mockResolvedValue([room({ hasPassword: true })]);
    const { s, notices } = await open(f);
    notices()[0].click();
    await flush();
    expect(f.lobby.joinGame).not.toHaveBeenCalled();
    const box = document.querySelector('.dw-dialog')!,
      field = box.querySelector('input')!;
    f.lobby.joinGame.mockRejectedValueOnce(new Error('Incorrect password'));
    type(field, 'nope');
    buttonOf(box, 'Join').click();
    await flush();
    expect(box.textContent).toContain('Incorrect password');
    expect(box.isConnected).toBe(true);
    type(field, 'open');
    buttonOf(box, 'Join').click();
    await flush();
    expect(f.lobby.joinGame).toHaveBeenLastCalledWith('room-1', 'open');
    expect(f.go).toHaveBeenCalledWith('waitingRoom', { gameId: 'room-1' });
    s.leave!();
  });

  it('finds a room by its short code or its number', async () => {
    expect(cleanCode(' V1St-GX_8!<b> ')).toBe('V1St-GX_8b');
    const { f, s } = await open(),
      field = s.el.querySelector<HTMLInputElement>('.lobby-code input')!,
      go = buttonOf(s.el.querySelector('.lobby-code')!, 'Join');
    go.click();
    await flush();
    expect(s.el.textContent).toContain('Enter an invite code');
    f.lobby.getGame.mockRejectedValueOnce(new Error('Game not found'));
    type(field, 'nothing');
    go.click();
    await flush();
    expect(s.el.textContent).toContain('Invalid invite code');
    f.lobby.resolveInvite.mockResolvedValueOnce(room({ id: 'by-code' }));
    type(field, 'ABC123');
    go.click();
    await flush();
    expect(f.go).toHaveBeenLastCalledWith('waitingRoom', { gameId: 'by-code' });
    s.leave!();
    const g = await open(),
      other = g.s.el.querySelector<HTMLInputElement>('.lobby-code input')!;
    type(other, 'V1StGXR8_Z5j');
    buttonOf(g.s.el.querySelector('.lobby-code')!, 'Join').click();
    await flush();
    expect(g.f.go).toHaveBeenLastCalledWith('waitingRoom', { gameId: 'V1StGXR8_Z5j' });
    g.s.leave!();
  });

  it('offers another try when the server is silent, and the login when the session is over', async () => {
    const f = fakeApp();
    f.lobby.getGames.mockRejectedValueOnce(new Error('down'));
    const { s } = await open(f);
    expect(s.el.textContent).toContain('Failed to load games');
    f.lobby.getGames.mockResolvedValue([room()]);
    buttonOf(s.el, 'Try Again').click();
    await flush();
    expect(s.el.querySelectorAll('.lobby-notice')).toHaveLength(1);
    f.lobby.getGames.mockRejectedValue(new AuthExpiredError());
    buttonOf(s.el, 'Refresh').click();
    await flush();
    expect(f.logout).toHaveBeenCalled();
    expect(f.go).toHaveBeenLastCalledWith('login', { message: 'Session expired, please log in again' });
    s.leave!();
  });

  it('leads to setup, history, leaderboard and out, and leaves no listener behind', async () => {
    const { f, s } = await open();
    buttonOf(s.el, 'Create Game').click();
    expect(f.go).toHaveBeenLastCalledWith('setup', { multiplayer: true });
    buttonOf(s.el, 'History').click();
    expect(f.go).toHaveBeenLastCalledWith('history', { fromLobby: true, tab: 'online' });
    buttonOf(s.el, 'Leaderboard').click();
    expect(f.go).toHaveBeenLastCalledWith('history', { fromLobby: true, tab: 'leaderboard' });
    buttonOf(s.el, 'Log Out').click();
    expect(f.logout).toHaveBeenCalled();
    expect(f.go).toHaveBeenLastCalledWith('login', {});
    s.leave!();
    expect(f.socket.disconnect).toHaveBeenCalled();
    expect(f.socket.listeners).toBe(0);
  });

  it('sends whoever is not logged in to the login', async () => {
    const f = fakeApp({ loggedIn: false });
    await show(lobbyScreen(f.app, {}));
    expect(f.go).toHaveBeenCalledWith('login', {});
  });
});
