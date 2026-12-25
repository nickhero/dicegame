import './hud.css';
import type { ChartView, Insets } from '../../world/contract';
import { h } from '../kit';
import { Actions, StatusLine } from './actions';
import { Announcer } from './announcer';
import { BattleBanner } from './battleBanner';
import { ChartPanel } from './chartPanel';
import { ChroniclePanel } from './chroniclePanel';
import { Marks } from './marks';
import type { Box } from './place';
import { Roster } from './roster';
import { Tools, type ToolsActions } from './tools';
import { TurnBanner } from './turnBanner';

export interface HudOptions {
  tools: ToolsActions;
  undo(): void;
  endTurn(): void;
  consider(on: boolean): void;
  propose(player: number): void;
  chat?(text: string): void;
  screenPos(id: number): { x: number; y: number };
  /** The space around the board that is taken, in CSS px. */
  insets(i: Insets): void;
  /** The board, for its small map. */
  board: ChartView;
  /** How many rulers the rail has to hold. */
  players: number;
  /** Printed small beside the chronicle, so a match can be played again. */
  seed?: number;
}

/** Width of the rail in pixels of the interface. The board gets the rest of the window, all of its height. */
const RAIL = 184,
  RAIL_NARROW = 158,
  /** Air at the edges of the board. */ AIR = 4,
  NARROW = 620,
  TIGHT = 730;

/**
 * Everything around the board, put in its place. Knows no rules. One rail holds it all, from top to bottom: whose turn it
 * is, the rulers, what has happened, what can be done, the small things. Nothing lies on the board but what is about it.
 */
export class Hud {
  readonly roster: Roster;
  readonly banner = new TurnBanner();
  readonly battle = new BattleBanner();
  readonly tools: Tools;
  readonly actions: Actions;
  readonly status = new StatusLine();
  readonly chronicle: ChroniclePanel;
  readonly marks: Marks;
  readonly chart: ChartPanel;
  readonly announcer = new Announcer();
  /** Read out by screen readers, not to be seen. */
  readonly spoken = h('p', { class: 'hud-spoken', 'aria-live': 'polite' });
  readonly el: HTMLElement;
  private readonly stand = h('div', { class: 'hud-top dw-pass' });
  /** What is going on right now, in the rail: a line of words, or the numbers of a quick fight. */
  private readonly land = h('div', { class: 'hud-about dw-pass' });
  private readonly now = h('div', { class: 'hud-now dw-pass' }, this.land, this.status.el);
  private readonly sizes: ResizeObserver;
  private free: Box = { left: 0, top: 0, right: 0, bottom: 0 };

  constructor(private readonly o: HudOptions) {
    this.roster = new Roster({ onPropose: o.propose });
    this.tools = new Tools(o.tools);
    this.actions = new Actions(o);
    this.chronicle = new ChroniclePanel({ onChat: o.chat, seed: o.seed, open: innerWidth / this.px >= NARROW });
    this.chart = new ChartPanel(o.board);
    this.marks = new Marks({ screenPos: o.screenPos, free: () => this.free });
    this.el = h(
      'div',
      { class: 'dw-screen hud' },
      this.marks.el,
      this.stand,
      h(
        'div',
        { class: 'hud-rail' },
        this.banner.el,
        this.roster.el,
        this.chronicle.el,
        this.now,
        this.actions.el,
        this.tools.el,
      ),
      this.chart.el,
      this.announcer.el,
      this.spoken,
    );
    // a button that was clicked must not keep the keys of the match
    this.el.addEventListener('pointerup', () => {
      const a = document.activeElement;
      if (a instanceof HTMLButtonElement && this.el.contains(a)) a.blur();
    });
    this.sizes = new ResizeObserver(() => this.measure());
  }

  /** Once it is in the page. */
  attach(): void {
    this.sizes.observe(this.el);
    this.sizes.observe(this.chart.el);
    this.measure();
    this.chart.start();
  }
  /** A fight that is watched has its banner over the board, a quick one is told in the rail. */
  fight(on: boolean, quick = false): void {
    if (!on) return;
    (quick ? this.now : this.stand).append(this.battle.el);
    this.battle.hang(null);
    this.battle.el.style.maxWidth = '';
  }
  /** The land under the pointer, told in the rail; null = none. */
  about(card: HTMLElement | null): void {
    this.land.replaceChildren(...(card ? [card] : []));
    const { classList } = this.el,
      room = this.chronicle.el.offsetHeight;
    // it may take the place of the log, never that of a ruler: what can be spared goes first
    classList.remove('scant', 'bare');
    for (const less of ['scant', 'bare']) if (card && this.land.offsetHeight > room) classList.add(less);
    classList.toggle('covered', !!card && room - this.land.offsetHeight < 40 * this.px);
  }
  /** The dice roll in a tray: the banner is its head. */
  tray({ x, y }: { x: number; y: number }): void {
    const { left, right } = this.free;
    this.battle.el.style.maxWidth = `${Math.floor(right - left)}px`;
    this.battle.hang({ x, y });
    const half = this.battle.el.offsetWidth / 2;
    this.battle.hang({ x: Math.max(left + half, Math.min(right - half, x)), y });
  }

  private get px(): number {
    return parseFloat(getComputedStyle(document.querySelector('#ui') ?? document.body).getPropertyValue('--px')) || 2;
  }
  private measure(): void {
    const { px } = this,
      { clientWidth: w, clientHeight: height } = this.el,
      narrow = w / px < NARROW,
      rail = (narrow ? RAIL_NARROW : RAIL) * px,
      air = AIR * px;
    this.el.classList.toggle('narrow', narrow);
    // what the rail needs besides the rulers, and for each of them
    this.el.classList.toggle('low', height / px < 255 + 22 * this.o.players);
    this.battle.el.classList.toggle('tight', w / px < TIGHT);
    this.el.style.setProperty('--rail', `${rail}px`);
    this.free = { left: rail + 2 * air, top: 2 * air, right: w - 2 * air, bottom: height - 2 * air };
    // in a small window the small map is half as large
    this.chart.el.classList.toggle('small', (w - rail) / px < 310);
    const { offsetWidth, offsetHeight } = this.chart.el;
    this.o.insets({
      left: rail + air,
      top: air,
      right: air,
      bottom: air,
      corner: { width: offsetWidth + 3 * px, height: offsetHeight + 3 * px },
    });
  }
  remove(): void {
    this.sizes.disconnect();
    this.marks.stop();
    this.chart.stop();
    this.announcer.clear();
  }
}
