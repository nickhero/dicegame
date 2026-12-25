import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '@dicewars/shared';
import {
  batchLine,
  battleLine,
  chatLine,
  Chronicle,
  actionLine,
  powerUpIn,
  type Line,
} from '../../src/ui/screens/game/chronicle';
import { MatchFlow, type FlowPort } from '../../src/ui/screens/game/flow';
import { fakeBoard, fight, settle, world } from './gameHelpers';

function match(
  state: GameState,
  o: {
    online?: boolean;
    spectator?: boolean;
    fog?: boolean;
    speed?: 'normal' | 'fast' | 'instant';
    cinematic?: boolean;
  } = {},
) {
  const board = fakeBoard(),
    lines: string[] = [],
    calls = {
      shown: vi.fn(),
      turnBegan: vi.fn(),
      battleBegan: vi.fn(),
      battleEnded: vi.fn(),
      playerFell: vi.fn(),
      pactsChanged: vi.fn(),
      decided: vi.fn(),
      over: vi.fn(),
    };
  const port: FlowPort = {
    board,
    chronicle: new Chronicle(['Ashford', 'Merewick', 'Tarnholt', 'Wrenmoor'], (t) => lines.push(t)),
    cinematic: () => o.cinematic ?? true,
    ...calls,
  };
  const flow = new MatchFlow(
    state,
    { player: o.spectator ? undefined : 0, online: !!o.online, spectator: !!o.spectator },
    port,
    { fog: !!o.fog, speed: o.speed ?? 'normal' },
  );
  flow.begin();
  board.log.length = 0;
  return { flow, board, lines, ...calls };
}
const lands = (): GameState =>
  world(
    [
      [0, 4, 1],
      [1, 2, 2],
      [1, 3, 3],
      [2, 2],
    ],
    { players: 3 },
  );

describe('flow of pictures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const pass = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };

  it('shows the state before a fight until the fight is over, although the controller has gone on', async () => {
    const s = lands(),
      m = match(s);
    s.territories[1].owner = 0;
    s.territories[1].dice = 3;
    s.territories[0].dice = 1;
    let told = false;
    void m.flow.battle(fight(0, 1, true, [0, 1]), s).then(() => {
      told = true;
    });
    m.flow.state(s);
    await pass();
    expect(m.board.log).toEqual(['battle 0>1']);
    expect(m.flow.fighting).toBe(true);
    expect(m.flow.shownState.territories[1].owner).toBe(1);
    expect(told).toBe(false);
    m.board.finish();
    await pass();
    expect(told).toBe(true);
    expect(m.board.log.slice(0, 2)).toEqual(['battle 0>1', 'sync 0:1 0:3 1:3 2:2']);
    expect(m.lines).toEqual(["Turn 1 — Ada's turn", '⚔️ Ada → AI 1 at Merewick (won 11 vs 3)']);
  });
  it('brings the camera to own fights only, and only when the player wants it', async () => {
    const run = async (o: object, by: [number, number], ids: [number, number]) => {
      const s = lands(),
        m = match(s, o);
      void m.flow.battle(fight(...ids, false, by), s);
      await pass();
      return m.board.battle.mock.calls[0]?.[1];
    };
    expect(await run({}, [0, 1], [0, 1])).toMatchObject({ speed: 1, spotlight: true, own: 'attacker' });
    expect(await run({}, [1, 0], [1, 0])).toMatchObject({ spotlight: true, own: 'defender' });
    expect(await run({}, [1, 2], [2, 3])).toMatchObject({ spotlight: false, own: undefined });
    expect(await run({ cinematic: false }, [0, 1], [0, 1])).toMatchObject({ spotlight: false });
    expect(await run({ speed: 'fast' }, [0, 1], [0, 1])).toMatchObject({ speed: 2 });
    expect(await run({ speed: 'instant' }, [0, 1], [0, 1])).toBeUndefined();
  });
  it('tells a new turn once, with bonus dice that fall from the sky', async () => {
    const s = lands(),
      m = match(s);
    s.currentPlayerIndex = 1;
    s.territories[0].dice = 6;
    m.flow.line({ text: 'Ada received 2 bonus dice', color: 1 }, true);
    m.flow.line({ text: "Turn 1 — AI 1's turn", color: 0xffffff }, true);
    m.flow.turnChanged({
      previousPlayerIndex: 0,
      currentPlayerIndex: 1,
      turnNumber: 1,
      bonusDice: 2,
      distribution: { playerId: 0, deltas: new Map([[0, 2]]), totalBonus: 2 },
      powerUpSpawns: [{ territoryId: 3, type: 'shield' }],
    });
    m.flow.state(s);
    await pass(1000);
    expect(m.board.log).toEqual(['dice 0+2', 'sync 0:6 1:2 1:3 2:2', 'turn 1 of 1']);
    expect(m.lines.slice(1)).toEqual([
      'Ada received 2 bonus dice',
      "Turn 1 — AI 1's turn",
      '⚡ Shield spawned on Wrenmoor (AI 2)',
    ]);
    expect(m.turnBegan).toHaveBeenCalledWith(expect.anything(), false);
  });
  it('tells who fell, and ends with the finale', async () => {
    const s = lands(),
      m = match(s);
    s.players[2].isAlive = false;
    s.territories[3].owner = 1;
    m.flow.state(s);
    await pass();
    expect(m.playerFell).toHaveBeenCalledWith(expect.anything(), 2);
    expect(m.lines).toContain('💀 AI 2 was eliminated!');
    s.winner = 0;
    m.flow.over(s, 0);
    await pass();
    expect(m.board.log.slice(-1)).toEqual(['finale 0 true']);
    expect(m.decided).toHaveBeenCalledOnce();
    expect(m.decided).toHaveBeenCalledWith(expect.objectContaining({ winner: 0, phase: 'gameOver' }), 0, undefined);
    expect(m.over).toHaveBeenCalledOnce();
    m.flow.state(s);
    await pass();
    expect(m.board.log.slice(-1)).toEqual(['finale 0 true']);
  });
  it('hides fights in the fog and tells only their outcome', async () => {
    const s = lands(),
      m = match(s, { fog: true });
    void m.flow.battle(fight(2, 3, true, [1, 2]), s);
    await pass();
    expect(m.board.battle).not.toHaveBeenCalled();
    expect(m.lines.slice(-1)[0]).toBe('⚔️ AI 1 → AI 2 in the fog (won)');
    const all = match(lands(), { fog: true, spectator: true });
    expect(all.flow.visible()).toBeUndefined();
  });
  it('foresees online what a fight does until the server says it, and knows a betrayal', async () => {
    const s = world(
        [
          [0, 4, 1],
          [1, 2],
        ],
        { pacts: [[0, 1]] },
      ),
      m = match(s, { online: true });
    void m.flow.battle(fight(1, 0, true, [1, 0]), s);
    await pass();
    m.board.finish();
    await pass();
    expect(m.board.log.slice(-1)).toEqual(['sync 1:1 1:1']);
    expect(m.lines.slice(1)).toEqual(['⚔️ AI 1 betrayed Ada!', '⚔️ AI 1 → Ada at Ashford (won 11 vs 3)']);
    expect(m.pactsChanged).toHaveBeenCalledWith(false);
  });
  it('keeps the order when the server is faster than the picture, and catches up', async () => {
    const s = lands(),
      m = match(s, { online: true });
    for (let i = 0; i < 5; i++) void m.flow.battle(fight(2, 3, false, [1, 2]), s);
    for (let i = 0; i < 5; i++) {
      await pass();
      m.board.finish();
    }
    await pass();
    expect(m.lines.filter((l) => l.startsWith('⚔️'))).toHaveLength(5);
    const speeds = m.board.battle.mock.calls.map((c) => c[1].speed);
    expect(speeds.length).toBeLessThan(5);
    expect(speeds).toContain(2);
  });
  it('gives a match between computers in instant mode a moment for every fight', async () => {
    const s = lands(),
      m = match(s, { spectator: true, speed: 'instant' });
    let done = false;
    void m.flow.battle(fight(2, 3, true, [1, 2]), s).then(() => {
      done = true;
    });
    await pass();
    expect(done).toBe(false);
    await pass(60);
    expect(done).toBe(true);
  });
  it('writes the words of a turn whose state never comes', async () => {
    const s = lands(),
      m = match(s, { online: true });
    m.flow.turnChanged({ previousPlayerIndex: 0, currentPlayerIndex: 1, turnNumber: 1, bonusDice: 3 });
    m.flow.over(s, 1);
    await pass();
    expect(m.lines).toEqual(expect.arrayContaining(['Ada received 3 bonus dice', "Turn 1 — AI 1's turn"]));
  });
  it('says nothing more once the match is left', async () => {
    const s = lands(),
      m = match(s);
    void m.flow.battle(fight(0, 1, true, [0, 1]), s);
    await pass();
    m.flow.over(s, 0);
    m.flow.stop();
    await pass();
    expect(m.over).not.toHaveBeenCalled();
  });
});

describe('words of the chronicle', () => {
  const s = lands();
  it('names Charge and Shield in a fight', () => {
    expect(battleLine(s, fight(0, 1, true, [0, 1], { attackerTotal: 18, defenderTotal: 6 })).text).toBe(
      '⚔️ Ada → AI 1 at T1 (won 18 vs 6 [⚡+7 Charge, 🛡️+3 Shield])',
    );
    expect(battleLine(s, fight(0, 1, false, [0, 1])).text).toBe('⚔️ Ada → AI 1 at T1 (lost 11 vs 12)');
  });
  it('takes chat as it was written', () => {
    expect(chatLine({ senderName: 'Bo', message: '&lt;b&gt;1 &amp;lt; 2&lt;/b&gt;', playerIndex: 1 }).text).toBe(
      '💬 [Bo]: <b>1 &lt; 2</b>',
    );
  });
  it('tells what computer players do online, attacks tell themselves', () => {
    const a = (actionType: string, details = {}) =>
      actionLine(s, { playerIndex: 1, actionType, details } as never)?.text;
    expect(a('attack')).toBeUndefined();
    expect(a('endTurn')).toBe('⏭️ AI 1 ends turn');
    expect(a('powerUp', { description: 'reinforced T2 (2→4 dice)' })).toBe('✨ AI 1 reinforced T2 (2→4 dice)');
    expect(a('surrender')).toBe('🏳️ AI 1 surrenders');
    expect(a('alliance', { type: 'broken', targetPlayerIndex: 0 })).toBe('⚔️ AI 1 betrayed Ada!');
    expect(
      batchLine(s, { playerIndex: 1, actionType: 'attack', details: { to: 0, attackerWins: false } } as never).text,
    ).toBe('⚡ AI 1: attack on T0 lost');
    expect(batchLine(s, { playerIndex: 1, actionType: 'endTurn', details: { bonusDice: 4 } } as never).text).toBe(
      '⚡ AI 1: ends turn (+4 dice)',
    );
  });
  it('reads power-ups out of the text', () => {
    expect(powerUpIn('reinforced T12 (2→4 dice)')).toEqual({ type: 'reinforce', id: 12 });
    expect(powerUpIn('fortified T3 with 2 dice from T7')).toEqual({ type: 'fortify', id: 3, from: 7 });
    expect(powerUpIn('discarded reinforce on T3 (already at max dice)')).toBeNull();
    expect(powerUpIn(4)).toBeNull();
  });
  it('writes the names of the lands and nothing twice in a chapter', () => {
    const out: Line[] = [],
      c = new Chronicle(['Ashford'], (text, color) => out.push({ text, color })),
      line = { text: 'T0 falls', color: 1 };
    c.once(line);
    c.once(line);
    c.chapter();
    c.once(line);
    expect(out.map((l) => l.text)).toEqual(['Ashford falls', 'Ashford falls']);
  });
});
