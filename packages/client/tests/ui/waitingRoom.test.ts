import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeAllDialogs } from '../../src/ui/kit';
import { waitingRoomScreen } from '../../src/ui/screens/waitingRoom';
import { buttonOf, fakeApp, flush, room, show } from './fakes';

const seat = (index: number, over: Record<string, unknown> = {}) => ({
  index,
  name: `P${index}`,
  isAI: false,
  ready: false,
  connected: true,
  userId: index ? `u${index}` : 'me',
  ...over,
});
const open = async (o: { isCreator?: boolean; players?: unknown[] } = {}) => {
  const f = fakeApp();
  f.socket.joinGame.mockResolvedValue({ success: true, data: { players: o.players ?? [seat(0)], maxPlayers: 4 } });
  f.lobby.getGame.mockResolvedValue(room({ id: 'V1StGXR8_Z5j', name: '<i>Iron</i> Coast' }));
  const s = await show(waitingRoomScreen(f.app, { gameId: 'V1StGXR8_Z5j', isCreator: o.isCreator }));
  await flush();
  return {
    f,
    s,
    seats: () => [...s.el.querySelectorAll('.seat')],
    state: () => s.el.querySelector('.ol-status')!.textContent,
  };
};
afterEach(() => closeAllDialogs());

describe('waiting room', () => {
  it('shows every seat with name, ready state and character, and what is free', async () => {
    const { s, seats } = await open({
      players: [
        seat(0, { ready: true }),
        seat(1, { name: '<b>Bo</b>' }),
        seat(2, { isAI: true, ready: true, personality: 'turtle', userId: undefined }),
      ],
    });
    expect(seats().map((x) => x.textContent)).toEqual([
      'P0Ready',
      '<b>Bo</b>Not ready',
      'P2Turtle',
      'Empty seatWaiting for player...',
    ]);
    expect(s.el.querySelector('.seat b b')).toBeNull();
    expect(seats()[0].classList.contains('mine')).toBe(true);
    s.leave!();
  });

  it('shows and copies the invite code', async () => {
    const write = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText: write } });
    const { s } = await open();
    expect(s.el.querySelector('output')!.textContent).toBe('V1StGXR8_Z5j');
    buttonOf(s.el, 'Copy').click();
    await flush();
    expect(write).toHaveBeenCalledWith('V1StGXR8_Z5j');
    expect(document.body.textContent).toContain('Invite code copied');
    vi.unstubAllGlobals();
    s.leave!();
  });

  it('lets the host start as soon as everybody is ready', async () => {
    const { f, s, state } = await open({ isCreator: true, players: [seat(0, { ready: true })] }),
      start = buttonOf(s.el, 'Start Game');
    expect(start.hidden).toBe(false);
    expect(start.disabled).toBe(true);
    f.socket.tell('game:playerJoined', { playerIndex: 1, name: 'Bo', isAI: false, userId: 'u1' });
    expect(s.el.textContent).toContain('Bo takes a seat');
    expect(start.disabled).toBe(true);
    f.socket.tell('game:readyState', { userId: 'u1', ready: true, readyPlayers: [] });
    expect(start.disabled).toBe(false);
    expect(state()).toBe('Everybody is ready.');
    start.click();
    await flush();
    expect(f.socket.startGame).toHaveBeenCalledWith('V1StGXR8_Z5j');
    s.leave!();
  });

  it('hides the start from guests, who can say that they are ready', async () => {
    const { f, s, seats } = await open();
    expect(buttonOf(s.el, 'Start Game').hidden).toBe(true);
    buttonOf(s.el, 'Ready').click();
    await flush();
    expect(f.socket.ready).toHaveBeenCalled();
    expect(seats()[0].textContent).toBe('P0Ready');
    s.leave!();
  });

  it('writes and shows chat as text', async () => {
    const { f, s } = await open(),
      field = s.el.querySelector<HTMLInputElement>('.chat-entry input')!;
    field.value = '  hello  ';
    buttonOf(s.el, 'Send').click();
    expect(f.socket.sendChat).toHaveBeenCalledWith('hello');
    expect(field.value).toBe('');
    f.socket.tell('game:chat', {
      playerIndex: 1,
      senderName: '<u>Bo</u>',
      message: '&lt;img src=x onerror=1&gt; &amp;amp;',
      timestamp: '2026-01-01T10:05:00Z',
    });
    const line = s.el.querySelector('.chat-list')!;
    expect(line.textContent).toContain('<u>Bo</u>');
    expect(line.textContent).toContain('<img src=x onerror=1> &amp;');
    expect(line.querySelector('img, u')).toBeNull();
    s.leave!();
  });

  it('goes into the match with the open socket and no listener of its own', async () => {
    const { f, s } = await open(),
      initialState = { turnNumber: 1 };
    f.socket.tell('game:stateUpdate', initialState);
    expect(f.go).toHaveBeenCalledWith(
      'game',
      { online: { gameId: 'V1StGXR8_Z5j', socket: f.socket, initialState, fog: false } },
      { wipe: true },
    );
    expect(f.socket.listeners).toBe(0);
    s.leave!();
    await flush();
    expect(f.socket.disconnect).not.toHaveBeenCalled();
    expect(f.socket.leaveGame).not.toHaveBeenCalled();
  });

  it('tells that the host has left and leads back to the lobby', async () => {
    const { f, s } = await open({ players: [seat(0, { userId: 'host' }), seat(1, { userId: 'me' })] });
    f.lobby.getGame.mockResolvedValue(room({ status: 'abandoned' }));
    f.socket.tell('game:playerLeft', { playerIndex: 0 });
    await flush();
    const box = document.querySelector('.dw-dialog')!;
    expect(box.textContent).toContain('The host has left');
    buttonOf(box, 'Back to Lobby').click();
    await flush();
    expect(f.go).toHaveBeenCalledWith('lobby', {});
    s.leave!();
  });

  it('gives the seat back when somebody leaves; a host with guests is asked first', async () => {
    const a = await open();
    buttonOf(a.s.el, 'Leave Room').click();
    await flush();
    expect(a.f.socket.leaveGame).toHaveBeenCalled();
    expect(a.f.go).toHaveBeenCalledWith('lobby', {});
    const b = await open({ isCreator: true, players: [seat(0), seat(1)] });
    buttonOf(b.s.el, 'Leave Room').click();
    await flush();
    expect(b.f.go).not.toHaveBeenCalled();
    buttonOf(document.querySelector('.dw-dialog')!, 'Leave').click();
    await flush();
    expect(b.f.go).toHaveBeenCalledWith('lobby', {});
  });

  it('says that the connection failed and tries again', async () => {
    const f = fakeApp();
    f.socket.connect.mockRejectedValueOnce(new Error('Connection failed'));
    const s = await show(waitingRoomScreen(f.app, { gameId: 'g' }));
    await flush();
    expect(s.el.querySelector('.ol-status')!.textContent).toBe('Connection failed');
    const again = buttonOf(s.el, 'Try Again');
    expect(again.hidden).toBe(false);
    again.click();
    await flush();
    expect(again.hidden).toBe(true);
    expect(s.el.querySelector('.ol-status')!.textContent).toBe('Waiting for players...');
    s.leave!();
  });
});
