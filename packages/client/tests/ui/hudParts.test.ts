import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BattleAnimationData } from '../../src/controllers/GameController';
import { Actions } from '../../src/ui/hud/actions';
import { Announcer } from '../../src/ui/hud/announcer';
import { BattleBanner, verdictText } from '../../src/ui/hud/battleBanner';
import { CHAT_LIMIT, ChatField } from '../../src/ui/hud/chatField';
import { ChroniclePanel } from '../../src/ui/hud/chroniclePanel';
import { askBetrayal, askExit, askProposal, askRestart, askSurrender, ConnectionLost } from '../../src/ui/hud/dialogs';
import { landCard } from '../../src/ui/hud/landCard';
import { EventLog } from '../../src/ui/hud/log';
import { Marks } from '../../src/ui/hud/marks';
import { besidePoint, keepInside } from '../../src/ui/hud/place';
import { powerMenu } from '../../src/ui/hud/powerMenu';
import { Roster } from '../../src/ui/hud/roster';
import { Tools } from '../../src/ui/hud/tools';
import { TurnBanner } from '../../src/ui/hud/turnBanner';
import { closeAllDialogs, closeTopDialog, isDialogOpen } from '../../src/ui/kit';
import { oddsOf } from '../../src/ui/screens/game/odds';
import { world } from './gameHelpers';

const click = (el: ParentNode, label: string) => {
  const b = [...el.querySelectorAll('button')].find(
    (x) => x.textContent!.includes(label) || x.title.includes(label) || x.getAttribute('aria-label')?.includes(label),
  );
  if (!b) throw new Error(`no button ${label}`);
  b.click();
};
const press = (el: Element, key: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>';
  localStorage.clear();
});
afterEach(() => {
  closeAllDialogs();
});
const ui = () => document.querySelector<HTMLElement>('#ui')!;

describe('roster', () => {
  const state = (o = {}) =>
      world(
        [
          [0, 4, 1],
          [1, 2, 2],
          [1, 3],
          [2, 2],
        ],
        { players: 3, pacts: [], ...o },
      ),
    rows = (r: Roster) => [...r.el.querySelectorAll('li')];
  it('shows lands, dice, the largest realm and the reserve', () => {
    const s = state(),
      r = new Roster();
    s.players[1].reserveDice = 5;
    r.update(s, { localPlayer: 0 });
    const b = [...rows(r)[1].querySelectorAll('.hud-stat b')].map((x) => x.textContent);
    expect(b).toEqual(['2', '5', '+5', '2']);
    expect(rows(r)[0].classList.contains('current')).toBe(true);
    expect(rows(r)[0].textContent).toContain('You');
  });
  it('offers a pact to those who are no allies yet, and shows how long one lasts', () => {
    const s = state({ pacts: [[0, 1]] }),
      onPropose = vi.fn(),
      r = new Roster({ onPropose });
    r.update(s, { localPlayer: 0 });
    expect(rows(r)[0].querySelector('.hud-propose')).toBeNull();
    expect(rows(r)[1].querySelector('.hud-propose')).toBeNull();
    expect(rows(r)[1].querySelector('.hud-pact.mine')!.textContent).toBe('3');
    rows(r)[2].querySelector<HTMLButtonElement>('.hud-propose')!.click();
    expect(onPropose).toHaveBeenCalledWith(2);
    r.update(s, { localPlayer: 0, pactTurns: false });
    expect(rows(r)[1].querySelector('.hud-pact')!.textContent).toBe('');
  });
  it('offers none to spectators, without alliances, to the fallen, or between the last two', () => {
    const count = (s: ReturnType<typeof state>, localPlayer?: number) => {
      const r = new Roster({ onPropose: vi.fn() });
      r.update(s, { localPlayer });
      return r.el.querySelectorAll('.hud-propose').length;
    };
    expect(count(state(), 0)).toBe(2);
    expect(count(state())).toBe(0);
    const none = state();
    none.allianceState = undefined;
    expect(count(none, 0)).toBe(0);
    const last = state();
    last.players[2].isAlive = false;
    expect(count(last, 0)).toBe(0);
  });
  it('tells who fell and who is gone', () => {
    const s = state(),
      r = new Roster();
    s.players[2].isAlive = false;
    r.update(s, { localPlayer: 0, offline: new Set([1]) });
    expect(rows(r)[2].textContent).toContain('Fallen');
    expect(rows(r)[1].classList.contains('offline')).toBe(true);
  });
});

describe('banner of a fight', () => {
  const total = (b: BattleBanner, side: string) => b.el.querySelector(`.${side} output`)!.textContent;
  it('counts up with the dice, adds Charge and Shield and stamps the verdict', () => {
    const b = new BattleBanner();
    b.begin({ name: 'Ada', player: 0 }, { name: 'Bo', player: 1 }, { local: 0 });
    b.onBeat({ type: 'die', side: 'attacker', value: 6, sum: 6 });
    b.onBeat({ type: 'die', side: 'attacker', value: 4, sum: 10 });
    b.onBeat({ type: 'bonus', side: 'attacker', amount: 7, total: 17 });
    b.onBeat({ type: 'die', side: 'defender', value: 2, sum: 2 });
    b.onBeat({ type: 'bonus', side: 'defender', amount: 3, total: 5 });
    b.onBeat({ type: 'verdict', won: true });
    expect(total(b, 'attacker')).toBe('17');
    expect(total(b, 'defender')).toBe('5');
    expect(b.el.textContent).toContain('+7 Charge');
    expect(b.el.textContent).toContain('+3 Shield');
    expect(b.el.querySelector('.hud-stamp')!.textContent).toBe('Victory!');
    expect(b.el.querySelectorAll('.attacker .dw-die')).toHaveLength(2);
    b.begin({ name: 'Bo', player: 1 }, { name: 'Ada', player: 0 });
    expect(total(b, 'attacker')).toBe('0');
    expect(b.el.querySelector('.hud-stamp')!.textContent).toBe('');
    b.hide();
    expect(b.el.hidden).toBe(true);
  });
  it('tells the result of a fight that is cut short', () => {
    const b = new BattleBanner(),
      data = { attackerTotal: 14, defenderTotal: 9, attackerWon: false } as BattleAnimationData;
    b.begin({ name: 'Ada', player: 0 }, { name: 'Bo', player: 1 }, { local: 0 });
    b.onBeat({ type: 'start', data });
    b.onBeat({ type: 'die', side: 'attacker', value: 6, sum: 6 });
    b.onBeat({ type: 'end' });
    expect([total(b, 'attacker'), total(b, 'defender')]).toEqual(['14', '9']);
    expect(b.el.querySelector('.hud-stamp')!.textContent).toBe('Defeat!');
  });
  it('hangs over the tray, or stands where the page puts it', () => {
    const b = new BattleBanner();
    b.hang({ x: 312.4, y: 80.6 });
    expect(b.el.classList.contains('tray')).toBe(true);
    expect([b.el.style.left, b.el.style.top]).toEqual(['312px', '81px']);
    b.hang(null);
    expect(b.el.classList.contains('tray')).toBe(false);
    expect(b.el.style.left).toBe('');
  });
  it('tells the end from the side of the player', () => {
    expect(
      [
        verdictText(true, 0, 1, 0),
        verdictText(false, 0, 1, 0),
        verdictText(true, 1, 0, 0),
        verdictText(false, 1, 0, 0),
        verdictText(true, 1, 2, 0),
        verdictText(false, 1, 2),
      ].map((v) => v.text),
    ).toEqual(['Victory!', 'Defeat!', 'Land lost!', 'Held!', 'Conquered', 'Repelled']);
  });
});

describe('chronicle and chat', () => {
  it('keeps the last lines and never takes text for HTML', () => {
    const l = new EventLog();
    for (let i = 0; i < 160; i++) l.add(`line ${i}`);
    l.add('<img src=x onerror=1> & more', 0xe94560);
    const li = l.el.querySelectorAll('li');
    expect(li).toHaveLength(150);
    expect(li[149].textContent).toBe('<img src=x onerror=1> & more');
    expect(l.el.querySelector('img')).toBeNull();
    l.clear();
    expect(l.el.querySelectorAll('li')).toHaveLength(0);
  });
  it('whispers the latest lines, opens, and remembers it', () => {
    const p = new ChroniclePanel();
    for (let i = 0; i < 6; i++) p.add(`line ${i}`, 0xffffff);
    expect(p.el.querySelectorAll('.hud-whispers li')).toHaveLength(4);
    expect(p.open).toBe(false);
    p.toggle();
    expect(p.el.classList.contains('open')).toBe(true);
    expect(new ChroniclePanel().open).toBe(true);
    expect(p.chat).toBeNull();
  });
  it('sends one trimmed line with Enter and closes', () => {
    const send = vi.fn(),
      c = new ChatField(send);
    ui().append(c.el);
    c.open();
    const input = c.el.querySelector('input')!;
    expect(c.isOpen).toBe(true);
    expect(document.activeElement).toBe(input);
    input.value = '  hello  ';
    press(input, 'Enter');
    expect(send.mock.calls).toEqual([['hello']]);
    expect(c.isOpen).toBe(false);
    c.open();
    input.value = '   ';
    press(input, 'Enter');
    c.open();
    input.value = 'x'.repeat(200);
    press(input, 'Enter');
    expect(send.mock.calls.slice(1)).toEqual([['x'.repeat(CHAT_LIMIT)]]);
  });
  it('closes with Escape without sending, and keeps its keys to itself', () => {
    const send = vi.fn(),
      outer = vi.fn(),
      c = new ChatField(send);
    ui().append(c.el);
    ui().addEventListener('keydown', outer);
    c.open();
    const input = c.el.querySelector('input')!;
    input.value = 'oops';
    press(input, 'Escape');
    expect(c.isOpen).toBe(false);
    expect(input.value).toBe('');
    expect(send).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('questions', () => {
  const answered = async (ask: () => Promise<boolean>, label: string) => {
    const p = ask();
    expect(isDialogOpen()).toBe(true);
    click(ui().querySelector('.dw-dialog footer')!, label);
    const a = await p;
    expect(isDialogOpen()).toBe(false);
    return a;
  };
  it('asks before leaving, giving up, starting anew and betraying', async () => {
    expect(await answered(() => askExit(false), 'Leave')).toBe(true);
    expect(await answered(() => askExit(true), 'Cancel')).toBe(false);
    expect(await answered(askRestart, 'No')).toBe(false);
    expect(await answered(askRestart, 'Yes')).toBe(true);
    expect(await answered(() => askSurrender(false), 'Surrender')).toBe(true);
    expect(await answered(() => askBetrayal('Bo'), 'Betray')).toBe(true);
    const p = askExit(true);
    expect(ui().textContent).toContain('Leaving will forfeit the match.');
    closeTopDialog();
    expect(await p).toBe(false);
  });
  it('shows an offer, takes closing for no, and does not put Accept under the space bar', async () => {
    const p = askProposal({ fromPlayer: 1, toPlayer: 0, duration: 5 }, 'Bo');
    expect(ui().textContent).toContain('Bo proposes a non-aggression pact (5 turns)');
    expect(document.activeElement?.tagName).not.toBe('BUTTON');
    closeTopDialog();
    expect(await p.answer).toBe(false);
    const q = askProposal({ fromPlayer: 1, toPlayer: 0, duration: 5 }, 'Bo');
    click(ui().querySelector('.dw-dialog footer')!, 'Accept');
    expect(await q.answer).toBe(true);
  });
  it('covers the match while the connection is gone', () => {
    const up = vi.fn(),
      c = new ConnectionLost(up);
    c.show(10);
    c.show(7);
    expect(ui().textContent).toContain('Retrying in 7s...');
    expect(ui().querySelectorAll('.dw-dialog')).toHaveLength(1);
    closeTopDialog();
    expect(c.isOpen).toBe(true);
    c.show(0);
    expect(ui().textContent).toContain('Reconnection failed');
    c.hide();
    expect(isDialogOpen()).toBe(false);
    c.show(0);
    click(ui(), 'Return to Lobby');
    expect(up).toHaveBeenCalledOnce();
  });
});

describe('cards over the land', () => {
  const s = world([
    [0, 4, 1],
    [1, 2, 2],
    [1, 1],
  ]);
  s.territories[1].powerUp = 'shield';
  it('tells what the board does not show: the name, the ruler, what lies there', () => {
    const own = landCard({ state: s, id: 0, name: 'Ashford', visible: true, player: 0 }).textContent!,
      foe = landCard({ state: s, id: 1, name: 'Merewick', visible: true, player: 0 }).textContent!;
    expect(own).toBe('AshfordYour land');
    for (const t of ['Merewick', 'AI 1', 'Shield Adds +3 to defender total']) expect(foe).toContain(t);
  });
  it('shows the odds of an attack', () => {
    const odds = oddsOf(s, 0, 1),
      t = landCard({
        state: s,
        id: 1,
        name: 'Merewick',
        visible: true,
        player: 0,
        odds,
      }).textContent!;
    expect(t).toContain(`${odds.percent}%`);
    expect(t).toContain(odds.word);
    expect(t).toContain('+3');
  });
  it('gives nothing away in the fog', () => {
    const t = landCard({ state: s, id: 1, name: 'Merewick', visible: false, player: 0 }).textContent;
    expect(t).toBe('MerewickHidden in the fog');
  });
  it('finds a place beside the land, inside the window', () => {
    const free = { left: 100, top: 50, right: 1000, bottom: 600 },
      size = { w: 200, h: 100 };
    expect(besidePoint({ x: 400, y: 300 }, size, 20, free)).toEqual({ x: 20, y: -50 });
    expect(besidePoint({ x: 900, y: 300 }, size, 20, free)).toEqual({ x: -220, y: -50 });
    expect(keepInside({ x: 0, y: 900 }, size, free)).toEqual({ x: 100, y: 500 });
  });
  it('asks what to do with a power-up', () => {
    const onUse = vi.fn(),
      onAttack = vi.fn(),
      el = powerMenu({ type: 'fortify', land: 'Ashford', canAttack: true, onUse, onAttack });
    click(el, 'Use Fortify');
    click(el, 'Attack');
    expect(onUse).toHaveBeenCalled();
    expect(onAttack).toHaveBeenCalled();
    expect(
      powerMenu({ type: 'reinforce', land: 'x', canAttack: false, onUse, onAttack }).querySelectorAll('button'),
    ).toHaveLength(1);
  });
  it('keeps marks that have not changed', () => {
    const m = new Marks({
        screenPos: () => ({ x: 5, y: 6 }),
        free: () => ({ left: 0, top: 0, right: 500, bottom: 500 }),
      }),
      make = vi.fn(() => document.createElement('i'));
    m.set([
      { id: 1, key: 'a', make },
      { id: 2, key: 'a', make },
    ]);
    m.set([{ id: 1, key: 'a', make }]);
    expect(make).toHaveBeenCalledTimes(2);
    expect(m.el.querySelectorAll('.hud-mark')).toHaveLength(1);
    m.openMenu(1, document.createElement('div'));
    expect(m.menuOpen).toBe(true);
    m.closeMenu();
    expect(m.menuOpen).toBe(false);
    m.stop();
  });
});

describe('frame of the board', () => {
  it('names the turn', () => {
    const t = new TurnBanner();
    t.update({ player: 1, name: 'Bo', turn: 7, mine: false });
    t.setMood('dusk');
    expect(t.el.textContent).toContain('Bo');
    expect(t.el.textContent).toContain('Turn 7 · Dusk');
    t.update({ player: 0, name: 'Ada', turn: 7, mine: true });
    expect(t.el.querySelector('.hud-turn-name')!.textContent).toBe('Your Turn');
    t.setClock(9);
    expect(t.el.querySelector('.late')!.textContent).toBe('9');
    t.setClock(null);
    expect(t.el.querySelector<HTMLElement>('.hud-turn-clock')!.hidden).toBe(true);
  });
  it('has the tools that fit the match', () => {
    const on = {
        pause: vi.fn(),
        speed: vi.fn(),
        mute: vi.fn(),
        look: vi.fn(),
        help: vi.fn(),
        settings: vi.fn(),
        restart: vi.fn(),
        surrender: vi.fn(),
        exit: vi.fn(),
      },
      t = new Tools(on),
      titles = () => [...t.el.querySelectorAll('button')].map((b) => b.title),
      base = {
        online: false,
        spectator: false,
        paused: false,
        speed: 'normal' as const,
        muted: false,
        look: 'map' as const,
        canSurrender: true,
      };
    t.update(base);
    expect(titles()).toEqual([
      'Show the 3D world (V)',
      'Speed: Normal (1, 2, 3)',
      'Sound off (M)',
      'Help (H)',
      'Settings',
      'Restart (R)',
      'Surrender (S)',
      'Leave (Esc)',
    ]);
    click(t.el, 'Leave');
    expect(on.exit).toHaveBeenCalled();
    t.el.querySelector<HTMLButtonElement>('[title^="Show the 3D"]')!.click();
    expect(on.look).toHaveBeenCalled();
    t.update({ ...base, look: 'diorama' });
    expect(titles()[0]).toBe('Show the 2D map (V)');
    t.update({ ...base, spectator: true, canSurrender: null });
    expect(titles()[0]).toBe('Pause (Space)');
    t.update({ ...base, online: true, canSurrender: false });
    expect(titles()).toEqual([
      'Show the 3D world (V)',
      'Sound off (M)',
      'Help (H)',
      'Settings',
      'Surrender (S)',
      'Leave the match (Esc)',
    ]);
    t.connection('disconnected');
    expect(t.el.textContent).toContain('Disconnected');
  });
  it('lets only the player end the turn whose turn it is', () => {
    const a = new Actions({ undo: vi.fn(), endTurn: vi.fn(), consider: vi.fn() }),
      end = a.el.querySelector<HTMLButtonElement>('.hud-end')!,
      undo = a.el.querySelector<HTMLButtonElement>('.hud-undo')!,
      base = { mine: true, acting: true, canUndo: false, spent: false, weak: 0 };
    a.update({ ...base, mine: false, acting: false });
    expect(a.el.hidden).toBe(true);
    a.update({ ...base, acting: false });
    expect(a.el.hidden).toBe(false);
    expect(end.disabled).toBe(true);
    a.update({ ...base, canUndo: true, spent: true, weak: 2 });
    expect(end.disabled).toBe(false);
    expect(undo.hidden).toBe(false);
    expect(end.classList.contains('call')).toBe(true);
    expect(a.el.textContent).toContain('2 weak borders');
    a.update(base);
    expect(undo.hidden).toBe(true);
  });
  it('announces and is quiet again', () => {
    vi.useFakeTimers();
    const a = new Announcer();
    a.say({ title: 'Your Turn', player: 0 });
    expect(a.el.textContent).toBe('Your Turn');
    vi.advanceTimersByTime(3000);
    expect(a.el.textContent).toBe('');
    vi.useRealTimers();
  });
});
