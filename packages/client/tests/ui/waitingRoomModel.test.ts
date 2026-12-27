import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Room, type RoomEvents, type Seat } from '../../src/ui/screens/waitingRoom/room';
import { FakeSocket, fakeLobby, flush, room as summary } from './fakes';
import { chatText } from '../../src/ui/screens/waitingRoom/chatText';

const seat = (index: number, over: Partial<Seat> = {}): Seat => ({
  index,
  name: `P${index}`,
  isAI: false,
  ready: false,
  connected: true,
  userId: `u${index}`,
  ...over,
});
let socket: FakeSocket,
  lobby: ReturnType<typeof fakeLobby>,
  events: { [K in keyof RoomEvents]: ReturnType<typeof vi.fn> };
async function open(o: { isCreator?: boolean; players: Seat[]; userId?: string }): Promise<Room> {
  socket.joinGame.mockResolvedValue({ success: true, data: { players: o.players, maxPlayers: 5 } });
  const r = new Room({
    gameId: 'g',
    isCreator: o.isCreator ?? false,
    socket: socket as never,
    token: 't',
    userId: o.userId ?? 'u1',
    lobby: lobby as never,
    events: events as unknown as RoomEvents,
  });
  await r.connect();
  return r;
}
beforeEach(() => {
  socket = new FakeSocket();
  lobby = fakeLobby();
  events = {
    onChange: vi.fn(),
    onArrived: vi.fn(),
    onLeft: vi.fn(),
    onChat: vi.fn(),
    onStart: vi.fn(),
    onClosed: vi.fn(),
  };
});

describe('Room', () => {
  it('takes seats and size from the server', async () => {
    const r = await open({
      players: [seat(0, { ready: true }), seat(1), seat(2, { isAI: true, ready: true, userId: undefined })],
    });
    expect(socket.connect).toHaveBeenCalledWith('t', '/game');
    expect(r.maxPlayers).toBe(5);
    expect(r.me!.index).toBe(1);
    expect(r.ready).toBe(false);
    expect(r.status.text).toBe('Waiting for players...');
  });
  it('lets only the host start, with everybody ready and two players', async () => {
    const r = await open({ isCreator: true, userId: 'u0', players: [seat(0)] });
    expect(r.canStart).toBe(false);
    await r.toggleReady();
    expect(r.canStart).toBe(false);
    socket.tell('game:playerJoined', { playerIndex: 1, name: 'Bo', isAI: false, userId: 'u1' });
    expect(events.onArrived).toHaveBeenCalledTimes(1);
    expect(r.canStart).toBe(false);
    socket.tell('game:readyState', { userId: 'u1', ready: true, readyPlayers: [] });
    expect(r.canStart).toBe(true);
    await r.start();
    expect(socket.startGame).toHaveBeenCalledWith('g');
    const guest = await open({ players: [seat(0, { ready: true }), seat(1, { ready: true })] });
    expect(guest.canStart).toBe(false);
  });
  it('is startable with computer players only besides the host', async () => {
    const r = await open({
      isCreator: true,
      userId: 'u0',
      players: [seat(0, { ready: true }), seat(1, { isAI: true, ready: true })],
    });
    expect(r.canStart).toBe(true);
  });
  it('says why it did not start', async () => {
    const r = await open({
      isCreator: true,
      userId: 'u0',
      players: [seat(0, { ready: true }), seat(1, { ready: true })],
    });
    socket.startGame.mockResolvedValue({ success: false, error: { message: 'At least 2 players required to start' } });
    await r.start();
    expect(r.status).toEqual({ text: 'At least 2 players required to start', bad: true });
    expect(r.canStart).toBe(true);
  });
  it('takes ready back when the server did not hear it', async () => {
    const r = await open({ players: [seat(0), seat(1)] });
    socket.ready.mockRejectedValue(new Error('Not connected'));
    await r.toggleReady();
    expect(r.ready).toBe(false);
    expect(r.status.text).toBe('Failed to update ready status');
  });
  it('hands over to the match with no listener left', async () => {
    await open({ players: [seat(0), seat(1)] });
    expect(socket.listeners).toBeGreaterThan(0);
    socket.tell('game:stateUpdate', { turnNumber: 1 });
    expect(events.onStart).toHaveBeenCalledWith({ turnNumber: 1 });
    expect(socket.listeners).toBe(0);
    expect(socket.disconnect).not.toHaveBeenCalled();
  });
  it('closes when the host leaves, not when a guest does', async () => {
    await open({ players: [seat(0), seat(1), seat(2)] });
    socket.tell('game:playerLeft', { playerIndex: 2 });
    await flush();
    expect(events.onClosed).not.toHaveBeenCalled();
    lobby.getGame.mockResolvedValue(summary({ status: 'abandoned' }));
    socket.tell('game:playerLeft', { playerIndex: 0 });
    await flush();
    expect(events.onClosed).toHaveBeenCalledWith('The host has left, the room is closed.');
    expect(socket.listeners).toBe(0);
  });
  it('reports a room that is gone', async () => {
    socket.joinGame.mockResolvedValue({ success: false, error: { message: 'Game not found' } });
    const r = new Room({
      gameId: 'g',
      isCreator: false,
      socket: socket as never,
      token: 't',
      userId: 'u1',
      lobby: lobby as never,
      events: events as unknown as RoomEvents,
    });
    await r.connect();
    expect(events.onClosed).toHaveBeenCalledWith('Game not found');
  });
  it('can try again after a failed connection', async () => {
    socket.connect.mockRejectedValueOnce(new Error('websocket error'));
    const r = await open({ players: [seat(0), seat(1)] });
    expect(r.phase).toBe('failed');
    expect(r.status).toEqual({ text: 'The server does not answer.', bad: true });
    await r.connect();
    expect(r.phase).toBe('open');
    expect(r.seats).toHaveLength(2);
  });
  it('gets a guest a new seat after a break, but a host has lost the room', async () => {
    const r = await open({ players: [seat(0), seat(1)] });
    socket.state('disconnected');
    expect(r.phase).toBe('lost');
    lobby.joinGame.mockRejectedValueOnce(new Error('Already in this game'));
    socket.state('connected');
    await flush();
    expect(lobby.joinGame).toHaveBeenCalledWith('g');
    expect(r.phase).toBe('open');
    expect(events.onClosed).not.toHaveBeenCalled();
    socket = new FakeSocket();
    await open({ isCreator: true, userId: 'u0', players: [seat(0)] });
    socket.state('disconnected');
    socket.state('connected');
    await flush();
    expect(events.onClosed).toHaveBeenCalledWith('The connection broke, so the room was closed.');
  });
  it('gives the seat back and hangs up, even if the server is silent', async () => {
    vi.useFakeTimers();
    const r = await open({ players: [seat(0), seat(1)] });
    socket.leaveGame.mockReturnValue(new Promise(() => {}));
    const done = r.leave();
    await vi.advanceTimersByTimeAsync(1300);
    await done;
    expect(socket.disconnect).toHaveBeenCalled();
    expect(socket.listeners).toBe(0);
    vi.useRealTimers();
  });
});

it('turns the HTML signs of the server back into text', () => {
  expect(chatText('1 &lt; 2 &amp;&amp; 3 &gt; 2 &amp;lt;')).toBe('1 < 2 && 3 > 2 &lt;');
});
