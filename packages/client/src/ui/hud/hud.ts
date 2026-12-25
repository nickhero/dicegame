import './hud.css';
import { h } from '../kit';
import { Actions, StatusLine } from './actions';
import { Announcer } from './announcer';
import { BattleBanner } from './battleBanner';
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
  insets(i: Box): void;
  /** Printed small in a corner, so a match can be played again. */
  seed?: number;
}

/** Where the interface of a match is, in pixels of the interface. The board gets the rest. */
const SIDE = 166,
  SIDE_NARROW = 134,
  TOP = 34,
  BOTTOM = 24,
  NARROW = 620,
  TIGHT = 730;

/** Everything around the board, put in its place. Knows no rules. */
export class Hud {
  readonly roster: Roster;
  readonly banner = new TurnBanner();
  readonly battle = new BattleBanner();
  readonly tools: Tools;
  readonly actions: Actions;
  readonly status = new StatusLine();
  readonly chronicle: ChroniclePanel;
  readonly marks: Marks;
  readonly announcer = new Announcer();
  /** Read out by screen readers, not to be seen. */
  readonly spoken = h('p', { class: 'hud-spoken', 'aria-live': 'polite' });
  readonly el: HTMLElement;
  private readonly sizes: ResizeObserver;
  private free: Box = { left: 0, top: 0, right: 0, bottom: 0 };

  constructor(private readonly o: HudOptions) {
    this.roster = new Roster({ onPropose: o.propose });
    this.tools = new Tools(o.tools);
    this.actions = new Actions(o);
    this.chronicle = new ChroniclePanel({ onChat: o.chat });
    this.marks = new Marks({ screenPos: o.screenPos, free: () => this.free });
    this.el = h(
      'div',
      { class: 'dw-screen hud' },
      this.marks.el,
      h('div', { class: 'hud-left dw-pass' }, this.roster.el, this.chronicle.el),
      h('div', { class: 'hud-top dw-pass' }, this.banner.el, this.battle.el),
      this.tools.el,
      this.status.el,
      this.actions.el,
      this.announcer.el,
      this.spoken,
      o.seed !== undefined && h('small', { class: 'hud-seed' }, `Seed: ${o.seed}`),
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
    this.sizes.observe(this.actions.el);
    this.measure();
  }
  fight(on: boolean): void {
    this.el.classList.toggle('fighting', on);
  }

  private measure(): void {
    const px = parseFloat(getComputedStyle(this.el).getPropertyValue('--px')) || 2,
      { clientWidth: w, clientHeight: height } = this.el,
      narrow = w / px < NARROW;
    this.el.classList.toggle('narrow', narrow);
    this.battle.el.classList.toggle('tight', !narrow && w / px < TIGHT);
    // the line of what to do keeps clear of the buttons beside it
    this.el.style.setProperty('--actions', `${this.actions.el.offsetWidth}px`);
    const i = { left: (narrow ? SIDE_NARROW : SIDE) * px, top: TOP * px, right: 6 * px, bottom: BOTTOM * px };
    this.free = { left: i.left + 6 * px, top: i.top + 8 * px, right: w - 6 * px, bottom: height - i.bottom };
    this.o.insets(i);
  }
  remove(): void {
    this.sizes.disconnect();
    this.marks.stop();
    this.announcer.clear();
  }
}
