import { describe, expect, it } from 'vitest';
import { commandFor, type KeyContext } from '../../src/ui/screens/game/keys';
import { isMyTurn, seatOf, statusOf } from '../../src/ui/screens/game/rules';
import { PICK_TEXT, Selection } from '../../src/ui/screens/game/selection';
import { world } from './gameHelpers';

//  0(me,4) - 1(foe,2) - 2(me,1) ; 0 - 3(me,3) ; 3 - 4(foe,5)
const board = (o = {}) =>
  world(
    [
      [0, 4, 1, 3],
      [1, 2, 2],
      [0, 1],
      [0, 3, 4],
      [1, 5],
    ],
    o,
  );

describe('selection', () => {
  it('goes from the own land to the target', () => {
    const s = board(),
      sel = new Selection();
    expect(sel.pick(0, s)).toEqual({ type: 'selected', id: 0, text: PICK_TEXT.target });
    expect(sel.targets(s)).toEqual([1]);
    expect(sel.pick(1, s)).toEqual({ type: 'attack', from: 0, to: 1 });
  });
  it('refuses foreign land, lands with one die and targets out of reach, and says why', () => {
    const s = board(),
      sel = new Selection();
    expect(sel.pick(1, s)).toEqual({ type: 'refused', text: PICK_TEXT.notYours });
    expect(sel.pick(2, s)).toEqual({ type: 'refused', text: PICK_TEXT.cannot });
    sel.pick(0, s);
    expect(sel.pick(4, s)).toEqual({ type: 'refused', text: PICK_TEXT.invalid });
    expect(sel.selected).toBe(0);
  });
  it('changes to another own land, and lets go on the second click or on land that cannot attack', () => {
    const s = board(),
      sel = new Selection();
    sel.pick(0, s);
    expect(sel.pick(3, s)).toMatchObject({ type: 'selected', id: 3 });
    expect(sel.pick(3, s)).toEqual({ type: 'cleared', text: PICK_TEXT.attackCancelled });
    expect(sel.open).toBe(false);
    sel.pick(0, s);
    expect(sel.pick(2, s)).toEqual({ type: 'cleared', text: PICK_TEXT.cancelled });
  });
  it('shows the odds first on a touch screen', () => {
    const s = board(),
      sel = new Selection();
    sel.pick(0, s, true);
    expect(sel.pick(1, s, true)).toMatchObject({ type: 'preview', id: 1 });
    expect(sel.pick(1, s, true)).toMatchObject({ type: 'attack' });
  });
  it('asks before an ally is attacked', () => {
    const s = board({ pacts: [[0, 1]] }),
      sel = new Selection();
    sel.pick(0, s);
    expect(sel.pick(1, s)).toEqual({ type: 'betray', from: 0, to: 1, ally: 1 });
  });
  it('asks what to do with a power-up that can be used, also where no attack is possible', () => {
    const s = board(),
      sel = new Selection();
    s.territories[0].powerUp = 'reinforce';
    s.territories[2].powerUp = 'fortify';
    s.territories[3].powerUp = 'charge';
    expect(sel.pick(0, s)).toEqual({ type: 'powerUp', id: 0, canAttack: true });
    expect(sel.pick(2, s)).toEqual({ type: 'powerUp', id: 2, canAttack: false });
    expect(sel.pick(3, s)).toMatchObject({ type: 'selected' });
    expect(sel.attackFrom(0)).toMatchObject({ type: 'selected', id: 0 });
  });
  it('moves dice to own land next door that has room', () => {
    const s = board(),
      sel = new Selection();
    expect(sel.startFortify(0)).toBe(PICK_TEXT.fortify);
    expect(sel.pick(1, s)).toEqual({ type: 'refused', text: PICK_TEXT.noFortify });
    expect(sel.focus(s, null, true).targets).toEqual([3]);
    expect(sel.pick(3, s)).toEqual({ type: 'fortify', from: 0, to: 3 });
    expect(sel.open).toBe(false);
    s.territories[3].dice = 8;
    sel.startFortify(0);
    expect(sel.focus(s, null, true).targets).toEqual([]);
    expect(sel.cancel()).toBe(PICK_TEXT.start);
    expect(sel.cancel()).toBeNull();
  });
  it('points out what can be done, and only the pointer while it is not the moment', () => {
    const s = board({ pacts: [[0, 1]] }),
      sel = new Selection();
    expect(sel.focus(s, 3, true)).toMatchObject({ attackable: [0, 3], targets: [], hoverId: 3, allied: [1, 4] });
    sel.pick(0, s);
    expect(sel.focus(s, 1, true)).toMatchObject({ selectedId: 0, attackable: [], targets: [1] });
    expect(sel.focus(s, 1, false)).toEqual({
      selectedId: null,
      targets: [],
      attackable: [],
      hoverId: 1,
      fortifyFrom: null,
      allied: [],
    });
  });
});

describe('whose moment it is', () => {
  it('knows the seat', () => {
    expect(seatOf(board({ human: 1 }), { online: false, spectator: false })).toEqual({
      player: 1,
      online: false,
      spectator: false,
    });
    expect(seatOf(board(), { online: true, spectator: false, index: -1 })).toEqual({
      player: undefined,
      online: true,
      spectator: true,
    });
  });
  it('lets only the player act whose turn it is', () => {
    const me = { player: 0, online: true, spectator: false };
    expect(isMyTurn(board(), me)).toBe(true);
    expect(isMyTurn(board({ current: 1 }), me)).toBe(false);
    const other = board({ current: 1 });
    other.players[1].isHuman = true;
    expect(isMyTurn(other, me)).toBe(false);
    expect(isMyTurn(board(), { ...me, spectator: true })).toBe(false);
    const over = board();
    over.winner = 0;
    expect(isMyTurn(over, me)).toBe(false);
  });
  it('says what is going on', () => {
    const me = { player: 0, online: false, spectator: false };
    expect(statusOf(board(), me)).toBe('Select a territory to attack from');
    expect(statusOf(board({ current: 1 }), me)).toBe('AI 1 is thinking...');
    expect(statusOf(board({ current: 1 }), { ...me, online: true })).toBe('Waiting for AI 1...');
    expect(statusOf(board(), { player: undefined, online: true, spectator: true })).toBe('Spectating online match');
  });
});

describe('keys', () => {
  const base: KeyContext = {
    online: false,
    spectator: false,
    battle: false,
    choosing: false,
    menu: false,
    pointing: false,
    acting: true,
    undoEnabled: true,
    calm: true,
  };
  const press = (key: string, c: Partial<KeyContext> = {}, e: Partial<KeyboardEvent> = {}) =>
    commandFor({ key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...e }, { ...base, ...c });
  it('keeps every key of the old game', () => {
    for (const [key, command] of Object.entries({
      e: 'endTurn',
      E: 'endTurn',
      ' ': 'endTurn',
      z: 'undo',
      s: 'surrender',
      r: 'restart',
      h: 'help',
      '?': 'help',
      m: 'mute',
      1: 'normal',
      2: 'fast',
      3: 'instant',
      Escape: 'exit',
      l: 'chronicle',
    }))
      expect(press(key), key).toBe(command);
  });
  it('moves the view at any time, also while others act', () => {
    for (const acting of [true, false]) {
      expect(press('+', { acting })).toBe('nearer');
      expect(press('=', { acting })).toBe('nearer');
      expect(press('-', { acting })).toBe('farther');
      expect(press('0', { acting })).toBe('whole');
      expect(press('v', { acting })).toBe('look');
    }
    expect(press('0', {}, { repeat: true })).toBeNull();
    expect(press('-', {}, { ctrlKey: true })).toBeNull();
  });
  it('steps back with Escape, nearest first', () => {
    expect(press('Escape', { battle: true, choosing: true })).toBe('skip');
    expect(press('Escape', { menu: true, choosing: true })).toBe('closeMenu');
    expect(press('Escape', { choosing: true })).toBe('cancel');
  });
  it('does not act for somebody else', () => {
    for (const key of ['e', ' ', 'z', 's']) expect(press(key, { acting: false }), key).toBeNull();
  });
  it('skips fights and pauses for spectators with Space', () => {
    expect(press(' ', { battle: true, acting: false })).toBe('skip');
    expect(press(' ', { spectator: true, battle: true })).toBe('pause');
    expect(press(' ', { spectator: true, online: true })).toBe('skip');
  });
  it('never ends the turn by hammering or holding a key', () => {
    expect(press(' ', { calm: false })).toBeNull();
    expect(press('e', {}, { repeat: true })).toBeNull();
    expect(press('e', { calm: false })).toBe('endTurn');
  });
  it('chats online and leaves pace and restart to the server', () => {
    expect(press('Enter', { online: true })).toBe('chat');
    expect(press('Enter')).toBeNull();
    for (const key of ['1', '2', '3', 'r']) expect(press(key, { online: true }), key).toBeNull();
  });
  it('plays on the board without a mouse', () => {
    expect(press('ArrowLeft')).toBe('left');
    expect(press('ArrowUp', { acting: false }, { repeat: true })).toBe('up');
    expect(press('ArrowDown', { menu: true })).toBeNull();
    expect(press('Enter', { pointing: true })).toBe('choose');
    expect(press('Enter', { pointing: true, online: true })).toBe('choose');
    expect(press('Enter', { pointing: true }, { repeat: true })).toBeNull();
    expect(press('Enter', { pointing: true, online: true, acting: false })).toBe('chat');
    expect(press('t', { online: true, pointing: true })).toBe('chat');
    expect(press('t')).toBeNull();
  });
  it('leaves the browser its own keys', () => {
    expect(press('r', {}, { ctrlKey: true })).toBeNull();
    expect(press('r', {}, { metaKey: true })).toBeNull();
    expect(press('x')).toBeNull();
    expect(press('z', { undoEnabled: false })).toBeNull();
  });
});
