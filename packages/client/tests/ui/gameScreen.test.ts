import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETUP, type GameSetupConfig } from '@dicewars/shared';
import { gameScreen } from '../../src/ui/screens/game';
import type { Match } from '../../src/ui/screens/game/match';
import { closeAllDialogs, isDialogOpen } from '../../src/ui/kit';
import type { BoardEvents } from '../../src/world/contract';
import { buttonOf, fakeApp, show } from './fakes';
import { settle, wire, world } from './gameHelpers';

const config = (o: Partial<GameSetupConfig> = {}): GameSetupConfig => ({
  ...DEFAULT_SETUP,
  playerCount: 3,
  territoryCount: 15,
  mapSeed: '7',
  speed: 'instant',
  ...o,
});
const pass = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};
const text = () => document.querySelector('#ui')!.textContent!;
const key = (m: Match, k: string) => m.key(new KeyboardEvent('keydown', { key: k }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  localStorage.clear();
});
afterEach(() => {
  closeAllDialogs();
  vi.useRealTimers();
});

describe('a match on this computer', () => {
  async function local(o: Partial<GameSetupConfig> = {}) {
    const f = fakeApp(),
      m = (await show(gameScreen(f.app, { config: config(o) }))) as Match;
    await pass();
    const events = (f.world.open.mock.calls as unknown as [unknown, BoardEvents][])[0][1];
    return { ...f, m, events };
  }

  it('opens the board, flies there and calls the player', async () => {
    const { world, audio, m } = await local();
    expect(world.open).toHaveBeenCalledOnce();
    // first the whole map, then down to the lands of the player
    const own = m.control.state.territories.filter((t) => t.owner === 0).map((t) => t.id);
    expect(world.arrive.mock.calls).toEqual([[own]]);
    expect(world.setInsets).toHaveBeenCalled();
    expect(audio.setScene).toHaveBeenCalledWith('board');
    expect(text()).toContain('Your Turn');
    expect(text()).toContain('Seed: 7');
    expect(m.control.acting).toBe(true);
  });
  it('attacks with two clicks on the board', async () => {
    const { m, events } = await local(),
      s = m.control.state,
      from = s.territories.find(
        (t) => t.owner === 0 && t.dice > 1 && t.neighbors.some((n) => s.territories[n].owner !== 0),
      )!,
      to = from.neighbors.find((n) => s.territories[n].owner !== 0)!,
      before = JSON.stringify(s.territories.map((t) => [t.owner, t.dice]));
    events.onPick!(from.id);
    expect(document.querySelectorAll('.hud-odds-chip').length).toBeGreaterThan(0);
    events.onHover!(to);
    expect(document.querySelector('.hud-land')!.textContent).toMatch(/\d+%/);
    events.onPick!(to);
    await pass(50);
    expect(JSON.stringify(s.territories.map((t) => [t.owner, t.dice]))).not.toBe(before);
    expect(text()).toMatch(/Player.*(won|lost) \d+ vs \d+/);
  });
  it('plays a whole match between computers to its end and closes the books', async () => {
    const { go } = await local({ spectatorMode: true, playerCount: 2 });
    for (let i = 0; i < 400 && !go.mock.calls.length; i++) await pass(200);
    expect(go).toHaveBeenCalledOnce();
    const [route, data] = go.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(route).toBe('gameOver');
    expect(data).toMatchObject({ isVictory: false, spectatorMode: true, playerNames: ['AI Blue', 'AI Red'] });
    expect(data.recording).toMatchObject({ gameConfig: { seed: 7, playerCount: 2, spectatorMode: true } });
    expect(data.config).toBeDefined();
  });
  it('asks before leaving, starts again with the same settings, and helps', async () => {
    const { m, go } = await local();
    key(m, 'Escape');
    expect(text()).toContain('End Game?');
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Cancel').click();
    await pass();
    expect(go).not.toHaveBeenCalled();
    key(m, 'r');
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Yes').click();
    await pass();
    expect(go).toHaveBeenCalledWith('game', { config: config() }, { wipe: true });
    key(m, 'h');
    expect(isDialogOpen()).toBe(true);
    closeAllDialogs();
    key(m, 'Escape');
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Leave').click();
    await pass();
    expect(go).toHaveBeenLastCalledWith('menu', {}, { wipe: true });
  });
  it('is played with the arrow keys and Enter, and says where they are', async () => {
    const f = fakeApp();
    f.world.screenPos.mockImplementation(((id: number) => ({
      x: (id % 5) * 100,
      y: Math.floor(id / 5) * 100,
    })) as never);
    const m = (await show(gameScreen(f.app, { config: config() }))) as Match;
    await pass(2000);
    const spoken = () => document.querySelector('.hud-spoken')!.textContent!;
    expect(key(m, 'ArrowRight')).toBe(true);
    const from = m.control.hoverId!,
      s = m.control.state;
    expect(s.territories[from].owner).toBe(0);
    expect(spoken()).toMatch(/your land, \d di(c)?e.*can attack/);
    key(m, 'Enter');
    expect(m.control.selection.selected).toBe(from);
    const targets = m.control.selection.targets(s);
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) if (m.control.hoverId === from) key(m, k);
    expect(targets).toContain(m.control.hoverId);
    expect(spoken()).toMatch(/\d+% to win/);
    key(m, 'Enter');
    await pass(50);
    expect(m.control.selection.selected).toBeNull();
  });
  it('moves the view with the keys, and brings the land into the picture that the arrow keys point at', async () => {
    const { m, world: w } = await local();
    await pass(2000);
    for (const k of ['+', '-', '0']) expect(key(m, k)).toBe(true);
    const [near, far] = w.zoomBy.mock.calls.map((c) => (c as unknown as [number])[0]);
    expect(near).toBeGreaterThan(1);
    expect(far).toBeLessThan(1);
    expect(w.toggleWhole).toHaveBeenCalledOnce();
    key(m, 'ArrowRight');
    expect(w.reveal).toHaveBeenLastCalledWith([m.control.hoverId]);
  });
  it('shows a spectator the whole map', async () => {
    const { world: w } = await local({ spectatorMode: true });
    expect(w.arrive.mock.calls).toEqual([[[]]]);
  });
  it('takes Enter back from a button once the arrow keys point at the board', async () => {
    const f = fakeApp();
    f.world.screenPos.mockImplementation(((id: number) => ({
      x: (id % 5) * 100,
      y: Math.floor(id / 5) * 100,
    })) as never);
    const m = (await show(gameScreen(f.app, { config: config() }))) as Match;
    await pass(2000);
    const end = document.querySelector<HTMLButtonElement>('.hud-end')!;
    end.focus();
    expect(document.activeElement).toBe(end);
    key(m, 'ArrowRight');
    expect(document.activeElement).not.toBe(end);
    key(m, 'Enter');
    expect(m.control.selection.selected).toBe(m.control.hoverId);
  });
  it('leaves Space and Enter to a button that has the focus', async () => {
    const { m } = await local(),
      end = document.querySelector<HTMLButtonElement>('.hud-end')!,
      press = (key: string, target: Element) => {
        const e = new KeyboardEvent('keydown', { key });
        Object.defineProperty(e, 'target', { value: target });
        return m.key(e);
      };
    await pass(2000);
    expect(press(' ', end)).toBe(false);
    expect(press('Enter', end)).toBe(false);
    expect(m.control.acting).toBe(true);
    expect(press('h', end)).toBe(true);
  });
  it('lets go of everything when it is left', async () => {
    const { m, world } = await local({ spectatorMode: true });
    m.leave();
    const calls = world.sync.mock.calls.length;
    await pass(5000);
    expect(world.sync.mock.calls.length).toBe(calls);
    expect(isDialogOpen()).toBe(false);
  });
  it('does not give away land in the fog', async () => {
    const { m, world: w } = await local({ fogOfWar: true });
    const seen = w.sync.mock.calls.slice(-1)[0] as unknown as [unknown, Set<number>];
    expect(seen[1].size).toBeLessThan(15);
    const hidden = m.control.state.territories.find((t) => !seen[1].has(t.id));
    if (!hidden) return;
    m.control.hover(hidden.id);
    await pass(400);
    expect(document.querySelector('.hud-land')!.textContent).toContain('Hidden in the fog');
  });
});

describe('a match on the server', () => {
  const land = (o = {}) => {
    const s = world(
      [
        [0, 4, 1],
        [1, 2, 2],
        [0, 3],
      ],
      { pacts: [], ...o },
    );
    s.players[1].isHuman = true;
    s.players[1].name = 'Bo';
    return s;
  };
  async function online(state = land(), initial: unknown = wire(state), over: Record<string, unknown> = {}) {
    const f = fakeApp(),
      socket = Object.assign(f.socket, {
        attack: vi.fn(async (): Promise<unknown> => ({ success: true })),
        endTurn: vi.fn(async () => ({ success: true })),
        respondAlliance: vi.fn(async () => ({ success: true })),
        reconnectGame: vi.fn(async (): Promise<unknown> => ({ success: true, data: wire(state) })),
        ...over,
      });
    const m = (await show(
      gameScreen(f.app, { online: { gameId: 'g', socket: socket as never, initialState: initial as never } }),
    )) as Match;
    await pass();
    return { ...f, socket, m, state };
  }
  const battle = {
    attackerTerritoryId: 0,
    defenderTerritoryId: 1,
    attackerDice: [6, 5],
    defenderDice: [1, 2],
    attackerTotal: 11,
    defenderTotal: 3,
    attackerWins: true,
    attackerPlayerIndex: 0,
    defenderPlayerIndex: 1,
  };

  it('sends the attack, shows it, then what the server says', async () => {
    const { m, socket, world: w } = await online();
    m.control.pick(0);
    m.control.pick(1);
    expect(socket.attack).toHaveBeenCalledWith(0, 1);
    socket.tell('game:battleResult', battle);
    await pass();
    expect(w.battle).toHaveBeenCalledOnce();
    expect(m.flow.shownState.territories[1].owner).toBe(0);
    const next = land();
    next.territories[1].owner = 0;
    next.territories[1].dice = 3;
    next.territories[0].dice = 1;
    socket.tell('game:stateUpdate', wire(next));
    await pass();
    expect(m.control.acting).toBe(true);
    expect(text()).toContain('Ada');
  });
  it('shows time and connections, which only the wire knows', async () => {
    const { m, socket, state } = await online();
    const w = wire(state, { turnTimerRemaining: 25 });
    w.players[1].connected = false;
    socket.tell('game:stateUpdate', w);
    await pass(300);
    expect(document.querySelector('.hud-turn-clock')!.textContent).toBe('25');
    expect(m.offline.has(1)).toBe(true);
    await pass(16000);
    expect(document.querySelector('.hud-turn-clock.late')!.textContent).toBe('9');
    socket.tell('game:playerReconnected', { playerIndex: 1 });
    expect(text()).toContain('Bo reconnected');
    expect(m.offline.has(1)).toBe(false);
    socket.tell('game:playerDisconnected', { playerIndex: 1, graceSeconds: 60 });
    expect(text()).toContain('Bo disconnected (60s grace)');
  });
  it('chats with Enter', async () => {
    const { m, socket } = await online();
    expect(key(m, 'Enter')).toBe(true);
    const input = document.querySelector<HTMLInputElement>('.hud-chat input')!;
    input.value = 'hello';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(socket.sendChat).toHaveBeenCalledWith('hello');
    socket.tell('game:chat', { senderName: 'Bo', message: 'a &lt; b', playerIndex: 1 });
    expect(text()).toContain('[Bo]: a < b');
  });
  it('puts an offer of peace to the player', async () => {
    const { socket } = await online();
    socket.tell('game:allianceProposal', { proposalId: 'p9', fromPlayerIndex: 1, toPlayerIndex: 0, duration: 5 });
    expect(text()).toContain('Bo proposes a non-aggression pact (5 turns)');
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Accept').click();
    await pass();
    expect(socket.respondAlliance).toHaveBeenCalledWith('p9', true);
  });
  it('covers the match while the server is away and goes on where it stands', async () => {
    const later = land({ current: 1 });
    later.turnNumber = 4;
    const back = wire(later, { localPlayerIndex: undefined }),
      {
        m,
        socket,
        world: w,
      } = await online(undefined, undefined, { reconnectGame: vi.fn(async () => ({ success: true, data: back })) });
    socket.state('disconnected');
    expect(text()).toContain('Retrying in 10s...');
    await pass(3000);
    expect(text()).toContain('Retrying in 7s...');
    socket.state('connected');
    await pass(200);
    expect(isDialogOpen()).toBe(false);
    expect(m.flow.shownState.turnNumber).toBe(4);
    expect(m.o.seat.player).toBe(0);
    const syncs = w.sync.mock.calls.length;
    socket.tell('game:stateUpdate', wire(land()));
    await pass();
    expect(w.sync.mock.calls.length).toBe(syncs + 1);
  });
  it('asks the server when no first state came along, and says so when there is no match', async () => {
    const f = await online(land(), null);
    expect(f.socket.reconnectGame).toHaveBeenCalledWith('g');
    expect(f.world.open).toHaveBeenCalled();
    closeAllDialogs();
    f.m.leave();
    const none = await online(land(), null, { reconnectGame: vi.fn(async () => ({ success: false })) });
    expect(text()).toContain('Match not found');
    buttonOf(none.m.el, 'Back').click();
    expect(none.go).toHaveBeenCalledWith('lobby', {});
  });
  it('ends with the result of the server and closes the line', async () => {
    const { socket, go } = await online();
    socket.tell('game:gameOver', { winnerIndex: 1, winnerName: 'Bo', stats: undefined });
    await pass(100);
    expect(socket.disconnect).toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith(
      'gameOver',
      expect.objectContaining({ winnerName: 'Bo', isVictory: false, online: true }),
      { wipe: true },
    );
  });
  it('forfeits only after a question, and closes the line without an alarm', async () => {
    const { m, socket, go } = await online();
    key(m, 'Escape');
    expect(text()).toContain('Leaving will forfeit the match.');
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Leave').click();
    await pass();
    expect(go).toHaveBeenCalledWith('lobby', {}, { wipe: true });
    expect(socket.disconnect).toHaveBeenCalled();
    expect(socket.states.size).toBe(0);
  });
  it('lets a spectator watch and leave without a question', async () => {
    const s = land(),
      { m, go } = await online(s, wire(s, { localPlayerIndex: -1 }));
    expect(m.control.acting).toBe(false);
    expect(text()).toContain('Spectating online match');
    key(m, 'Escape');
    expect(go).toHaveBeenCalledWith('lobby', {}, { wipe: true });
  });
});
