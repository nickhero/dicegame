import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETUP,
  loadHistory,
  setStorageAdapter,
  type GameRecorder,
  type GameRecording,
  type GameSetupConfig,
  type GameState,
  type WireGameState,
} from '@dicewars/shared';
import { gameScreen } from '../../src/ui/screens/game';
import type { Match } from '../../src/ui/screens/game/match';
import { Timeline } from '../../src/ui/screens/replay/timeline';
import { closeAllDialogs } from '../../src/ui/kit';
import { fakeApp, room, show } from './fakes';
import { settle, wire, world } from './gameHelpers';

const pass = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};
const text = () => document.querySelector('#ui')!.textContent!;
const press = (m: Match, key: string) => m.key(new KeyboardEvent('keydown', { key }));
const ending = () => {
  let end = () => {};
  return {
    finale: vi.fn(
      () =>
        new Promise<void>((r) => {
          end = r;
        }),
    ),
    end: () => end(),
  };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  localStorage.clear();
  setStorageAdapter(localStorage);
});
afterEach(() => {
  closeAllDialogs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A row of lands: 0 belongs to Ada, 1 to Bo next door, the rest to a computer player further away. */
const row = (o = {}): GameState => {
  const s = world(
    [
      [0, 4, 1],
      [1, 2, 2],
      [2, 3, 3],
      [2, 5, 4],
      [2, 6],
    ],
    {
      pacts: [
        [0, 1],
        [1, 2],
      ],
      ...o,
    },
  );
  s.players[1].isHuman = true;
  s.players[1].name = 'Bo';
  s.territories[3].powerUp = 'charge';
  return s;
};
const full = (s: GameState, over: Partial<WireGameState> = {}) =>
  wire(s, {
    alliances: (s.allianceState?.alliances ?? []).map((a) => ({
      player1Index: a.player1,
      player2Index: a.player2,
      formedOnTurn: 1,
    })),
    powerUpLocations: s.territories.filter((t) => t.powerUp).map((t) => ({ territoryId: t.id, type: t.powerUp! })),
    ...over,
  });

async function online(
  o: {
    state?: GameState;
    initial?: unknown;
    fog?: boolean;
    roomFog?: boolean;
    socket?: Record<string, unknown>;
    battle?: () => Promise<void>;
  } = {},
) {
  const f = fakeApp(),
    state = o.state ?? row(),
    back = full(state, { localPlayerIndex: undefined });
  f.lobby.getGame.mockImplementation(async (id: string) =>
    room({ id, config: { ...room().config, fogOfWar: o.roomFog ?? false } }),
  );
  if (o.battle) f.world.battle.mockImplementation(o.battle);
  const socket = Object.assign(f.socket, {
    attack: vi.fn(async (): Promise<unknown> => ({ success: true })),
    endTurn: vi.fn(async () => ({ success: true })),
    reconnectGame: vi.fn(async (): Promise<unknown> => ({ success: true, data: back })),
    ...o.socket,
  });
  const m = (await show(
    gameScreen(f.app, {
      online: {
        gameId: 'g',
        socket: socket as never,
        initialState: (o.initial === undefined ? full(state) : o.initial) as never,
        fog: o.fog,
      } as never,
    }),
  )) as Match;
  await pass();
  return { ...f, socket, m, state };
}
const shown = (w: { sync: { mock: { calls: unknown[][] } } }) => {
  const [s, seen] = w.sync.mock.calls.slice(-1)[0] as [GameState, Set<number> | undefined];
  return {
    seen: seen && [...seen].sort(),
    owners: s.territories.map((t) => t.owner),
    dice: s.territories.map((t) => t.dice),
    power: s.territories.map((t) => t.powerUp),
  };
};
const hit = (from: number, to: number, by: [number, number], won = false) => ({
  attackerTerritoryId: from,
  defenderTerritoryId: to,
  attackerDice: [3, 2],
  defenderDice: won ? [1] : [6],
  attackerTotal: 5,
  defenderTotal: won ? 1 : 6,
  attackerWins: won,
  attackerPlayerIndex: by[0],
  defenderPlayerIndex: by[1],
});

const config = (o: Partial<GameSetupConfig> = {}): GameSetupConfig => ({
  ...DEFAULT_SETUP,
  playerCount: 2,
  territoryCount: 15,
  mapSeed: '7',
  speed: 'instant',
  alliances: false,
  powerUps: false,
  ...o,
});
async function local(o: Partial<GameSetupConfig> = {}, finale?: () => Promise<void>) {
  const f = fakeApp();
  if (finale) f.world.finale.mockImplementation(finale);
  const m = (await show(gameScreen(f.app, { config: config(o) }))) as Match;
  await pass();
  return { ...f, m };
}
/** Leaves the enemy one land with a single die next to eight of ours. */
function lastStand(m: Match): [number, number] {
  const s = m.control.state,
    last = s.territories[3],
    from = last.neighbors[0];
  for (const t of s.territories) {
    t.owner = 0;
    t.dice = 8;
  }
  last.owner = 1;
  last.dice = 1;
  m.flow.state(s);
  return [from, last.id];
}
/** An own land with an enemy next door, with dice set so that the outcome is certain enough to wait for. */
function border(m: Match, mine: number, theirs: number): [number, number] {
  const s = m.control.state;
  for (const t of s.territories)
    if (t.owner === 0)
      for (const n of t.neighbors)
        if (s.territories[n].owner !== 0) {
          t.dice = mine;
          s.territories[n].dice = theirs;
          m.flow.state(s);
          return [t.id, n];
        }
  throw new Error('no border');
}

describe('1. fog on the server', () => {
  it('hides what the server sends too much of, from the very first picture', async () => {
    const { world: w } = await online({ fog: true });
    const [s, , seen] = w.open.mock.calls[0] as unknown as [GameState, unknown, Set<number>];
    expect([...seen].sort()).toEqual([0, 1]);
    expect(s.territories.map((t) => t.owner)).toEqual([0, 1, -1, -1, -1]);
    expect(s.territories[3]).toMatchObject({ dice: 0, powerUp: undefined });
    expect(shown(w)).toMatchObject({ seen: [0, 1], owners: [0, 1, -1, -1, -1], power: Array(5).fill(undefined) });
  });
  it('asks the room when nobody said whether there is fog', async () => {
    const { world: w, lobby } = await online({ roomFog: true });
    expect(lobby.getGame).toHaveBeenCalledWith('g');
    expect(shown(w).seen).toEqual([0, 1]);
    const clear = await online({ roomFog: false });
    expect(shown(clear.world).seen).toBeUndefined();
    expect(shown(clear.world).owners).toEqual([0, 1, 2, 2, 2]);
  });
  it('stays in the fog while the room does not answer, asks again, and misses nothing meanwhile', async () => {
    const f = fakeApp(),
      state = row({ current: 1 });
    let answer: (fog: boolean | null) => void = () => {};
    f.lobby.getGame.mockImplementation(
      (id: string) =>
        new Promise((yes, no) => {
          answer = (fog) =>
            fog === null ? no(new Error('down')) : yes(room({ id, config: { ...room().config, fogOfWar: fog } }));
        }),
    );
    const m = (await show(
      gameScreen(f.app, { online: { gameId: 'g', socket: f.socket as never, initialState: full(state) as never } }),
    )) as Match;
    await pass();
    expect(shown(f.world)).toMatchObject({ seen: [0, 1], owners: [0, 1, -1, -1, -1] });
    // the turn goes on while nobody has answered yet
    const next = row();
    next.turnNumber = 2;
    f.socket.tell('game:stateUpdate', full(next));
    await pass(1000);
    expect(m.control.acting).toBe(true);
    answer(null);
    await pass(1600);
    expect(f.lobby.getGame).toHaveBeenCalledTimes(2);
    expect(shown(f.world).seen).toEqual([0, 1]);
    answer(false);
    await pass(100);
    expect(shown(f.world)).toMatchObject({ seen: undefined, owners: [0, 1, 2, 2, 2] });
    m.leave();
  });
  it('keeps the fog after a lost connection and when a player is handed to the computer', async () => {
    const { socket, world: w } = await online({ fog: true });
    socket.state('disconnected');
    await pass(1000);
    socket.state('connected');
    await pass(200);
    expect(socket.reconnectGame).toHaveBeenCalled();
    expect(shown(w)).toMatchObject({ seen: [0, 1], owners: [0, 1, -1, -1, -1] });
    socket.tell('game:stateUpdate', full(row()));
    await pass();
    expect(shown(w)).toMatchObject({ seen: [0, 1], owners: [0, 1, -1, -1, -1], power: Array(5).fill(undefined) });
    expect(text()).not.toContain('expired');
  });
  it('shows no fight and no dice on the move when one end lies in the fog', async () => {
    const { socket, world: w } = await online({ fog: true, state: row({ current: 2 }) });
    socket.tell('game:battleResult', hit(2, 1, [2, 1]));
    await pass();
    expect(w.battle).not.toHaveBeenCalled();
    expect(text()).toContain('(lost 5 vs 6)');
    socket.tell('game:battleResult', hit(1, 2, [1, 2]));
    await pass();
    expect(w.battle).not.toHaveBeenCalled();
    expect(text()).toContain('AI 2 in the fog');
    socket.tell('game:battleResult', hit(1, 0, [1, 0]));
    await pass();
    expect(w.battle).toHaveBeenCalledOnce();
    const act = (description: string) =>
      socket.tell('game:aiAction', { playerIndex: 2, actionType: 'powerUp', details: { description } });
    act('fortified T1 with 2 dice from T2');
    act('fortified T2 with 2 dice from T1');
    act('fortified T4 with 2 dice from T3');
    act('fortified T0 with 1 dice from T1');
    await pass();
    expect(w.powerUpUsed.mock.calls).toEqual([
      ['fortify', 1, null],
      ['fortify', 1],
      ['fortify', 0, 1],
    ]);
  });
  it('forgets what goes out of sight with a lost land', async () => {
    const s = world(
      [
        [0, 4, 1],
        [0, 2, 2],
        [1, 3, 3],
        [1, 5],
      ],
      { pacts: [] },
    );
    s.players[1].isHuman = true;
    const { socket, world: w } = await online({ fog: true, state: s });
    expect(shown(w).seen).toEqual([0, 1, 2]);
    socket.tell('game:battleResult', hit(2, 1, [1, 0], true));
    await pass();
    expect(shown(w)).toMatchObject({ seen: [0, 1], owners: [0, 1, -1, -1], dice: [4, 2, 0, 0] });
  });
  it('names no land in the fog', async () => {
    const { socket, m } = await online({ fog: true });
    const names = (m as unknown as { names: string[] }).names;
    socket.tell('game:aiAction', {
      playerIndex: 2,
      actionType: 'powerUp',
      details: { description: 'reinforced T4 (6→8 dice)' },
    });
    socket.tell('game:turnChanged', {
      previousPlayerIndex: 2,
      currentPlayerIndex: 0,
      turnNumber: 2,
      bonusDice: 1,
      powerUpSpawns: [
        { territoryId: 3, type: 'charge' },
        { territoryId: 1, type: 'shield' },
      ],
    });
    const next = row();
    next.turnNumber = 2;
    socket.tell('game:stateUpdate', full(next));
    await pass(1000);
    expect(text()).toContain('uses Reinforce in the fog');
    expect(text()).not.toMatch(/6.8 dice/);
    expect(text()).toContain(`Shield spawned on ${names[1]}`);
    expect(text()).not.toContain(names[4]);
    expect(text()).not.toContain(names[3]);
  });
});

describe('2. leaving during the finale', () => {
  it('writes the match down before the finale, and Escape leads to the result', async () => {
    const e = ending(),
      { m, go, world: w } = await local({}, e.finale),
      [from, to] = lastStand(m);
    await pass();
    m.control.pick(from);
    m.control.pick(to);
    await pass(200);
    expect(w.finale).toHaveBeenCalledOnce();
    expect(loadHistory()).toHaveLength(1);
    expect(go).not.toHaveBeenCalled();
    const won = localStorage.getItem('dicewars_achievements');
    expect(press(m, 'Escape')).toBe(true);
    await pass();
    expect(go).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith('gameOver', expect.objectContaining({ isVictory: true, winnerIndex: 0 }), {
      wipe: true,
    });
    e.end();
    await pass(500);
    expect(go).toHaveBeenCalledOnce();
    expect(loadHistory()).toHaveLength(1);
    expect(localStorage.getItem('dicewars_achievements')).toBe(won);
  });
  it('takes a click on land or sea for the same', async () => {
    for (const how of ['land', 'sea'] as const) {
      localStorage.clear();
      const e = ending(),
        { m, go, world: w } = await local({}, e.finale),
        [from, to] = lastStand(m),
        events = (w.open.mock.calls[0] as unknown as [unknown, { onPick(id: number): void; onCancel(): void }])[1];
      await pass();
      events.onPick(from);
      events.onPick(to);
      await pass(200);
      expect(w.finale, how).toHaveBeenCalledOnce();
      if (how === 'land') events.onPick(from);
      else events.onCancel();
      await pass();
      expect(go, how).toHaveBeenCalledWith('gameOver', expect.anything(), { wipe: true });
      m.leave();
    }
  });
  it('does not lose the match either when somebody leaves while the last fight is still shown', async () => {
    const f = fakeApp();
    f.world.battle.mockImplementation(() => new Promise(() => {}));
    const m = (await show(gameScreen(f.app, { config: config({ speed: 'normal' }) }))) as Match;
    await pass();
    const [from, to] = lastStand(m);
    await pass();
    m.control.pick(from);
    m.control.pick(to);
    await pass(300);
    expect(m.flow.fighting).toBe(true);
    document.querySelector<HTMLButtonElement>('.hud-tools button:last-child')!.click();
    await pass(100);
    expect(loadHistory()).toHaveLength(1);
    expect(f.go).toHaveBeenCalledWith('gameOver', expect.objectContaining({ isVictory: true }), { wipe: true });
    expect(f.go).toHaveBeenCalledOnce();
  });
});

describe('3. a match that ended while the line was down', () => {
  const ended = (over = {}) => {
    const s = row();
    for (const t of s.territories) t.owner = 1;
    s.players[0].isAlive = s.players[2].isAlive = false;
    s.winner = 1;
    return full(s, { gameOver: true, winner: 1, localPlayerIndex: undefined, ...over });
  };
  it('ends for everybody who comes back, once', async () => {
    const {
      socket,
      go,
      world: w,
    } = await online({ socket: { reconnectGame: vi.fn(async () => ({ success: true, data: ended() })) } });
    socket.state('disconnected');
    await pass(1000);
    socket.state('connected');
    await pass(200);
    expect(w.finale).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith(
      'gameOver',
      expect.objectContaining({ winnerIndex: 1, winnerName: 'Bo', isVictory: false, online: true }),
      { wipe: true },
    );
    socket.tell('game:gameOver', { winnerIndex: 1, stats: {} });
    await pass(200);
    expect(go).toHaveBeenCalledOnce();
  });
  it('ends once when the message came first', async () => {
    const e = ending(),
      f = await online({ socket: { reconnectGame: vi.fn(async () => ({ success: true, data: ended() })) } });
    f.world.finale.mockImplementation(e.finale);
    f.socket.tell('game:gameOver', { winnerIndex: 1, stats: {} });
    await pass();
    f.socket.state('disconnected');
    await pass(500);
    f.socket.state('connected');
    await pass(200);
    e.end();
    await pass(200);
    expect(e.finale).toHaveBeenCalledOnce();
    expect(f.go).toHaveBeenCalledOnce();
  });
  it('ends when the first answer already says so', async () => {
    const { go } = await online({
      initial: null,
      socket: { reconnectGame: vi.fn(async () => ({ success: true, data: ended({ localPlayerIndex: 0 }) })) },
    });
    await pass(200);
    expect(go).toHaveBeenCalledWith('gameOver', expect.objectContaining({ winnerIndex: 1 }), { wipe: true });
  });
});

describe('4. the picture and the orders', () => {
  it('takes no order before the picture has caught up with the turn', async () => {
    let end = () => {};
    const {
      m,
      socket,
      world: w,
    } = await online({
      state: row({ current: 1 }),
      battle: () =>
        new Promise<void>((r) => {
          end = r;
        }),
    });
    w.skipBattle.mockImplementation(() => end());
    socket.tell('game:battleResult', hit(1, 0, [1, 0]));
    const mine = row({ current: 0 });
    mine.turnNumber = 2;
    socket.tell('game:turnChanged', { previousPlayerIndex: 1, currentPlayerIndex: 0, turnNumber: 2, bonusDice: 0 });
    socket.tell('game:stateUpdate', full(mine));
    await pass();
    expect(m.flow.fighting).toBe(true);
    expect(m.control.acting).toBe(false);
    await m.control.endTurn();
    press(m, 'e');
    expect(socket.endTurn).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLButtonElement>('.hud-end')!.disabled).toBe(true);
    m.control.pick(0);
    expect(w.skipBattle).toHaveBeenCalled();
    expect(m.control.selection.selected).toBeNull();
    await pass();
    expect(m.flow.fighting).toBe(false);
    expect(m.control.acting).toBe(true);
    expect(document.querySelector<HTMLButtonElement>('.hud-end')!.disabled).toBe(false);
    m.control.pick(0);
    expect(m.control.selection.selected).toBe(0);
  });
  it('catches up with everything in one click', async () => {
    const ends: (() => void)[] = [],
      {
        m,
        socket,
        world: w,
      } = await online({
        state: row({ current: 1 }),
        battle: () =>
          new Promise<void>((r) => {
            ends.push(r);
          }),
      });
    w.skipBattle.mockImplementation(() => ends.forEach((r) => r()));
    for (let i = 0; i < 2; i++) socket.tell('game:battleResult', hit(1, 0, [1, 0]));
    const mine = row({ current: 0 });
    mine.turnNumber = 2;
    socket.tell('game:stateUpdate', full(mine));
    await pass();
    m.control.pick(0);
    await pass();
    expect(m.control.acting).toBe(true);
    expect(m.control.selection.selected).toBeNull();
  });
  it('only skips on a click on the sea while the own fight is shown', async () => {
    let end = () => {};
    const {
        m,
        socket,
        world: w,
      } = await online({
        battle: () =>
          new Promise<void>((r) => {
            end = r;
          }),
      }),
      events = (w.open.mock.calls[0] as unknown as [unknown, { onCancel(): void }])[1];
    w.skipBattle.mockImplementation(() => end());
    m.control.pick(0);
    socket.attack.mockImplementation(async () => {
      socket.tell('game:battleResult', hit(0, 1, [0, 1]));
      return { success: true };
    });
    const s = row();
    s.allianceState!.alliances = [];
    socket.tell('game:stateUpdate', full(s));
    await pass();
    m.control.pick(1);
    await pass();
    expect(m.flow.fighting).toBe(true);
    events.onCancel();
    await pass();
    expect(m.flow.fighting).toBe(false);
  });
});

describe('5. undo', () => {
  const attacks = (r: GameRecording) => r.turns.flatMap((t) => t.actions).filter((a) => a.type === 'attack');
  it('takes the attack out of the recording and the statistics as well', async () => {
    const { m, go } = await local({ undoEnabled: true }),
      [from, to] = border(m, 8, 1);
    await pass();
    const held = m.control.state.territories.filter((t) => t.owner === 0).length;
    m.control.pick(from);
    m.control.pick(to);
    await pass(100);
    expect(m.control.state.territories[to].owner).toBe(0);
    await m.control.undo();
    await pass();
    expect(m.control.state.territories[to].owner).toBe(1);
    const [a, b] = lastStand(m);
    await pass();
    m.control.pick(a);
    m.control.pick(b);
    await pass(300);
    const out = (
      go.mock.calls[0] as unknown as [
        string,
        {
          recording: GameRecording;
          stats: {
            totalBattles: number;
            perPlayer: Map<
              number,
              {
                attacksInitiated: number;
                territoriesCaptured: number;
                maxTerritories: number;
                longestWinStreak: number;
              }
            >;
          };
        },
      ]
    )[1];
    expect(attacks(out.recording)).toHaveLength(1);
    expect(attacks(out.recording)[0]).toMatchObject({ attackerId: a, defenderId: b });
    expect(out.stats.totalBattles).toBe(1);
    expect(out.stats.perPlayer.get(0)).toMatchObject({
      attacksInitiated: 1,
      territoriesCaptured: 1,
      longestWinStreak: 1,
    });
    expect(held).toBeGreaterThan(0);
    const [saved] = loadHistory();
    expect(attacks(saved.recording)).toHaveLength(1);
    expect(saved.totalBattles).toBe(1);
  });
  it('lets the replay end where the match stands', async () => {
    const { m } = await local({ undoEnabled: true, playerCount: 3 }),
      { controller } = m as unknown as { controller: { recorder: GameRecorder } },
      s = m.control.state,
      [from, to] = border(m, 8, 1),
      loser = s.territories[to].owner;
    await pass();
    m.control.pick(from);
    m.control.pick(to);
    await pass(100);
    expect(s.territories[to].owner).toBe(0);
    await m.control.undo();
    await pass();
    expect(s.territories[to].owner).toBe(loser);
    const line = new Timeline(controller.recorder.getRecording(null, ''));
    expect(line.length).toBe(0);
    await m.control.endTurn();
    for (let i = 0; i < 40 && s.turnNumber < 3; i++) {
      await pass(200);
      if (m.control.acting) await m.control.endTurn();
    }
    const all = new Timeline(controller.recorder.getRecording(null, ''));
    expect(all.length).toBeGreaterThan(2);
    expect(all.at(all.length).territories.map((t) => t.owner)).toEqual(s.territories.map((t) => t.owner));
  });
});

describe('6. a lost attack', () => {
  it('is no error on this computer', async () => {
    const { m } = await local(),
      [from, to] = border(m, 2, 8);
    await pass();
    m.control.pick(from);
    m.control.pick(to);
    await pass(100);
    expect(m.control.state.territories[to].owner).toBe(1);
    expect(text() + document.body.textContent).not.toContain('Attack failed');
  });
  it('but a refused one is, here and there', async () => {
    const { m } = await local(),
      [from] = border(m, 2, 8);
    await pass();
    const c = (m as unknown as { controller: { attack(a: number, b: number): Promise<boolean> } }).controller;
    expect(await c.attack(from, from)).toBe(false);
    const s = row({ pacts: [] }),
      on = await online({ state: s, socket: { attack: vi.fn(async () => ({ success: false })) } });
    on.m.control.pick(0);
    on.m.control.pick(1);
    await pass();
    expect(document.body.textContent).toContain('Attack failed');
  });
});

describe('7. what people type', () => {
  it('stays as it was typed', async () => {
    const { socket, m } = await online();
    socket.tell('game:chat', { senderName: 'Bo T2', message: 'T1 &lt;testing&gt; &amp; T2', playerIndex: 1 });
    expect(text()).toContain('[Bo T2]: T1 <testing> & T2');
    const names = (m as unknown as { names: string[] }).names;
    socket.tell('game:battleResult', hit(1, 0, [1, 0]));
    await pass(100);
    expect(text()).toContain(names[0]);
  });
  it('goes for the names of players too', async () => {
    const s = row({ current: 1 });
    s.players[1].name = 'T1';
    const { socket, m } = await online({ state: s }),
      names = (m as unknown as { names: string[] }).names;
    socket.tell('game:playerDisconnected', { playerIndex: 1, graceSeconds: 60 });
    expect(text()).toContain('T1 disconnected');
    socket.tell('game:battleResult', hit(1, 0, [1, 0]));
    await pass(100);
    expect(document.querySelector('.hud-chronicle')!.textContent).toMatch(new RegExp(`T1.*Ada at ${names[0]}`));
  });
});
