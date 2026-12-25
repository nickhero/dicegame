import { describe, expect, it, vi } from 'vitest';
import { GameErrorCode, type GameState } from '@dicewars/shared';
import type { IGameController } from '../../src/controllers/GameController';
import { errorToast, MatchControl, type ControlPort } from '../../src/ui/screens/game/control';
import { Chronicle } from '../../src/ui/screens/game/chronicle';
import { MatchFlow } from '../../src/ui/screens/game/flow';
import { Lifeline } from '../../src/ui/screens/game/lifeline';
import { ProposalDesk } from '../../src/ui/screens/game/proposals';
import { PICK_TEXT } from '../../src/ui/screens/game/selection';
import { fakeBoard, fakeController, fight, settle, world } from './gameHelpers';

const lands = (o = {}): GameState =>
  world(
    [
      [0, 4, 1, 2],
      [1, 2, 3],
      [0, 3],
      [1, 3],
    ],
    o,
  );
function setup(
  state = lands(),
  over: Partial<IGameController> = {},
  seat = { player: 0 as number | undefined, online: false, spectator: false },
) {
  const board = fakeBoard(),
    controller = fakeController(state, over),
    port = {
      toast: vi.fn(),
      status: vi.fn(),
      cue: vi.fn(),
      changed: vi.fn(),
      powerUpMenu: vi.fn(),
      closeMenu: vi.fn(),
      askBetrayal: vi.fn(async () => true),
      powerUpUsed: vi.fn(),
    } satisfies ControlPort,
    lines: string[] = [];
  const flow = new MatchFlow(
    state,
    seat,
    {
      board,
      chronicle: new Chronicle([], (t) => lines.push(t)),
      shown: vi.fn(),
      turnBegan: vi.fn(),
      battleBegan: vi.fn(),
      battleEnded: vi.fn(),
      playerFell: vi.fn(),
      pactsChanged: vi.fn(),
      decided: vi.fn(),
      over: vi.fn(),
      cinematic: () => true,
    },
    { fog: false, speed: 'normal' },
  );
  flow.begin();
  return { board, controller, port, flow, lines, control: new MatchControl(controller, flow, seat, port) };
}

describe('orders of the player', () => {
  it('attacks in two clicks and is locked until the fight has been shown', async () => {
    const s = lands(),
      m = setup(s, {
        attack: vi.fn(async (a: number, b: number) => {
          void m.flow.battle(fight(a, b, false, [0, 1]), s);
          m.flow.state(s);
          return true;
        }),
      });
    m.control.pick(0);
    expect(m.port.cue).toHaveBeenLastCalledWith('board.select');
    expect(m.port.status).toHaveBeenLastCalledWith(PICK_TEXT.target);
    m.control.pick(1);
    await settle();
    expect(m.controller.attack).toHaveBeenCalledWith(0, 1);
    expect(m.control.acting).toBe(false);
    m.control.pick(2);
    await settle();
    expect(m.controller.attack).toHaveBeenCalledTimes(1);
    expect(m.board.skipBattle).toHaveBeenCalled();
    expect(m.control.acting).toBe(true);
    expect(m.control.selection.open).toBe(false);
    expect(m.port.status).toHaveBeenLastCalledWith(PICK_TEXT.start);
  });
  it('says when the server refuses or is gone, and lets the player go on', async () => {
    const no = setup(lands(), { attack: vi.fn(async () => false) });
    no.control.pick(0);
    no.control.pick(1);
    await settle();
    expect(no.port.toast).toHaveBeenCalledWith('Attack failed', 'error');
    expect(no.control.acting).toBe(true);
    const gone = setup(lands(), {
      endTurn: vi.fn(async () => {
        throw new Error('Not connected');
      }),
    });
    await gone.control.endTurn();
    expect(gone.port.toast).toHaveBeenCalledWith('End turn failed', 'error');
    expect(gone.control.acting).toBe(true);
  });
  it('asks before a betrayal and takes no for an answer', async () => {
    const s = lands({ pacts: [[0, 1]] }),
      m = setup(s);
    m.port.askBetrayal.mockResolvedValueOnce(false);
    m.control.pick(0);
    m.control.pick(1);
    await settle();
    expect(m.port.askBetrayal).toHaveBeenCalledWith('AI 1');
    expect(m.controller.attack).not.toHaveBeenCalled();
    expect(m.control.selection.open).toBe(false);
    m.control.pick(0);
    m.control.pick(1);
    await settle();
    expect(m.controller.attack).toHaveBeenCalledWith(0, 1);
    expect(m.lines).toContain('⚔️ You betrayed AI 1!');
  });
  it('asks what to do with a power-up, then uses it', async () => {
    const s = lands();
    s.territories[0].powerUp = 'fortify';
    const m = setup(s);
    m.control.pick(0);
    expect(m.port.powerUpMenu).toHaveBeenCalledWith(0, true);
    m.control.startFortify(0);
    m.control.pick(2);
    await settle();
    expect(m.controller.usePowerUp).toHaveBeenCalledWith('fortify', 2, 0);
    expect(m.port.powerUpUsed).toHaveBeenCalledWith('fortify', 2, 0);
    m.control.attackFrom(0);
    expect(m.control.selection.selected).toBe(0);
    m.control.cancel();
    await m.control.usePowerUp('reinforce', 0);
    expect(m.controller.usePowerUp).toHaveBeenLastCalledWith('reinforce', 0, undefined);
  });
  it('takes back one attack, and says when there is none', async () => {
    const m = setup();
    await m.control.undo();
    expect(m.controller.undo).toHaveBeenCalled();
    expect(m.port.cue).toHaveBeenCalledWith('board.undo');
    const none = setup(lands(), { canUndo: () => false });
    await none.control.undo();
    expect(none.port.toast).toHaveBeenCalledWith('Nothing to undo', 'info');
  });
  it('does nothing while it is not the turn of the player', async () => {
    const m = setup(lands({ current: 1 }));
    m.control.pick(0);
    await m.control.endTurn();
    await m.control.surrender();
    await m.control.undo();
    await m.control.usePowerUp('reinforce', 0);
    for (const f of ['attack', 'endTurn', 'surrender', 'undo', 'usePowerUp'] as const)
      expect(m.controller[f], f).not.toHaveBeenCalled();
  });
  it('sounds a target under the pointer once', () => {
    const m = setup();
    m.control.pick(0);
    m.port.cue.mockClear();
    m.control.hover(1);
    m.control.hover(1);
    expect(m.port.cue.mock.calls).toEqual([['board.target']]);
  });
  it('answers quietly when the pointer enters a land that can attack', () => {
    const m = setup();
    m.port.cue.mockClear();
    m.control.hover(0);
    m.control.hover(1);
    expect(m.port.cue.mock.calls).toEqual([['board.hover']]);
  });
  it('sets the pace here, but not online', () => {
    const m = setup();
    m.control.setSpeed('fast');
    expect(m.controller.setSpeed).toHaveBeenCalledWith('fast');
    expect(m.port.toast).toHaveBeenCalledWith('Speed: Fast', 'info');
    const on = setup(lands(), {}, { player: 0, online: true, spectator: false });
    on.control.setSpeed('fast');
    expect(on.controller.setSpeed).not.toHaveBeenCalled();
  });
  it('pauses for spectators', () => {
    const m = setup(lands({ human: null }), {}, { player: undefined, online: false, spectator: true });
    m.control.togglePause();
    expect(m.controller.pause).toHaveBeenCalled();
    m.control.togglePause();
    expect(m.controller.resume).toHaveBeenCalled();
    const me = setup();
    me.control.togglePause();
    expect(me.controller.pause).not.toHaveBeenCalled();
  });
  it('gives the page a moment between turns without delays', () => {
    vi.useFakeTimers();
    const m = setup(lands({ current: 1 }));
    m.control.breathe();
    expect(m.controller.pause).not.toHaveBeenCalled();
    m.control.setSpeed('instant');
    m.control.breathe();
    expect(m.controller.pause).toHaveBeenCalledOnce();
    expect(m.controller.resume).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(m.controller.resume).toHaveBeenCalledOnce();
    m.control.breathe();
    m.control.hold(true);
    vi.advanceTimersByTime(50);
    expect(m.controller.resume).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it('offers a pact and tells online what became of it', async () => {
    const s = lands({ pacts: [] }),
      m = setup(s, {}, { player: 0, online: true, spectator: false });
    await m.control.propose(1);
    expect(m.port.toast).toHaveBeenLastCalledWith('Alliance proposed to AI 1', 'info');
    s.allianceState!.alliances.push({ player1: 0, player2: 1, createdTurn: 1, duration: 5 });
    await m.control.propose(1);
    expect(m.port.toast).toHaveBeenLastCalledWith('🤝 Alliance formed with AI 1!', 'success');
  });
  it('puts errors of the server into words', () => {
    const e = (code: GameErrorCode) => errorToast({ code, message: 'raw' } as never);
    expect(e(GameErrorCode.GAME_NOT_YOUR_TURN)).toEqual({ text: 'Not your turn!', kind: 'warning' });
    expect(e(GameErrorCode.GAME_TERRITORY_OWN).text).toBe('Invalid target');
    expect(e(GameErrorCode.AUTH_TOKEN_EXPIRED).text).toBe('Session expired. Please log in again.');
  });
});

describe('offers of peace', () => {
  function desk() {
    const asked: number[] = [],
      answers: ((yes: boolean) => void)[] = [],
      state = { closed: new Set<number>(), occupied: false },
      close = vi.fn(),
      answer = vi.fn(async () => {}),
      hold = vi.fn();
    return {
      desk: new ProposalDesk({
        ask: (p) => {
          asked.push(p.fromPlayer);
          return { answer: new Promise((r) => answers.push(r)), close };
        },
        isOpen: (p) => !state.closed.has(p.fromPlayer),
        answer,
        hold,
        occupied: () => state.occupied,
      }),
      asked,
      answers,
      state,
      close,
      answer,
      hold,
    };
  }
  const from = (fromPlayer: number) => ({ proposalId: `p${fromPlayer}`, fromPlayer, toPlayer: 0, duration: 5 });
  it('asks one after the other and passes the answers on while the match waits', async () => {
    const d = desk();
    d.desk.offer(from(1));
    d.desk.offer(from(2));
    d.desk.offer(from(1));
    expect(d.asked).toEqual([1]);
    expect(d.hold).toHaveBeenLastCalledWith(true);
    d.answers[0](true);
    await settle();
    expect(d.answer).toHaveBeenCalledWith(from(1), true);
    expect(d.asked).toEqual([1, 2]);
    d.answers[1](false);
    await settle();
    expect(d.answer).toHaveBeenLastCalledWith(from(2), false);
    expect(d.hold).toHaveBeenLastCalledWith(false);
  });
  it('drops what has become pointless', async () => {
    const d = desk();
    d.desk.offer(from(1));
    d.desk.offer(from(2));
    d.state.closed.add(1);
    d.state.closed.add(2);
    d.desk.review();
    expect(d.close).toHaveBeenCalled();
    expect(d.asked).toEqual([1]);
    d.answers[0](true);
    await settle();
    expect(d.answer).not.toHaveBeenCalled();
  });
  it('waits until another window is closed', () => {
    vi.useFakeTimers();
    const d = desk();
    d.state.occupied = true;
    d.desk.offer(from(1));
    expect(d.asked).toEqual([]);
    d.state.occupied = false;
    vi.advanceTimersByTime(500);
    expect(d.asked).toEqual([1]);
    vi.useRealTimers();
  });
});

describe('the way to the server', () => {
  function line(rejoin: () => Promise<boolean>) {
    let tell!: (s: 'connected' | 'connecting' | 'disconnected') => void;
    const off = vi.fn(),
      port = { state: vi.fn(), lost: vi.fn(), rejoin: vi.fn(rejoin) },
      l = new Lifeline(
        {
          state: 'connected',
          onConnectionStateChange: (h) => {
            tell = h;
            return off;
          },
        },
        port,
      );
    return { l, port, off, tell: (s: 'connected' | 'connecting' | 'disconnected') => tell(s) };
  }
  it('counts down, and takes the seat again when the server is back', async () => {
    vi.useFakeTimers();
    const m = line(async () => true);
    expect(m.port.state).toHaveBeenCalledWith('connected');
    m.tell('disconnected');
    m.tell('disconnected');
    expect(m.port.lost.mock.calls).toEqual([[10]]);
    vi.advanceTimersByTime(3000);
    expect(m.port.lost).toHaveBeenLastCalledWith(7);
    m.tell('connecting');
    m.tell('connected');
    await settle();
    expect(m.port.rejoin).toHaveBeenCalledOnce();
    expect(m.port.lost).toHaveBeenLastCalledWith(null);
    vi.advanceTimersByTime(5000);
    expect(m.port.lost).toHaveBeenLastCalledWith(null);
    vi.useRealTimers();
  });
  it('gives up after ten seconds, but not for good', async () => {
    vi.useFakeTimers();
    const m = line(async () => true);
    m.tell('disconnected');
    vi.advanceTimersByTime(15000);
    expect(m.port.lost).toHaveBeenLastCalledWith(0);
    m.tell('connected');
    await settle();
    expect(m.port.lost).toHaveBeenLastCalledWith(null);
    vi.useRealTimers();
  });
  it('says so when the match is gone, and is silent after leaving', async () => {
    const m = line(async () => {
      throw new Error('gone');
    });
    m.tell('disconnected');
    m.tell('connected');
    await settle();
    expect(m.port.lost).toHaveBeenLastCalledWith(0);
    m.l.stop();
    expect(m.off).toHaveBeenCalled();
  });
});
