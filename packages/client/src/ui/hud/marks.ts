import './marks.css';
import { h, icon } from '../kit';
import { besidePoint, keepInside, type Box, type Spot } from './place';

interface Mark {
  el: HTMLElement;
  id: number;
}
interface Card extends Mark {
  /** Lands it should not hide. */ avoid: readonly number[];
  from?: Spot;
}

/**
 * What hangs over single lands: chances of an attack, warnings, the card of the land under the pointer, the menu of a
 * power-up. The camera is never quite still, so everything is put in its place anew with every picture.
 */
export class Marks {
  readonly el = h('div', { class: 'hud-marks dw-pass' });
  private readonly points = h('div', { class: 'dw-pass' });
  private readonly cards = h('div', { class: 'dw-pass' });
  private marks: Mark[] = [];
  private card: Card | null = null;
  private menu: Card | null = null;
  private frame = 0;

  constructor(
    private readonly o: {
      /** On the page, in CSS px. */ screenPos: (id: number) => { x: number; y: number };
      /** The part of the page that belongs to the board. */ free: () => Box;
    },
  ) {
    this.el.append(this.points, this.cards);
  }

  /** Replaces the marks. The same content on the same land stays where it is. */
  set(list: readonly { id: number; key: string; make: () => HTMLElement }[]): void {
    const old = new Map(this.marks.map((m) => [m.el.dataset.key, m]));
    this.marks = list.map(({ id, key, make }) => {
      const k = `${id}:${key}`,
        was = old.get(k);
      if (was) {
        old.delete(k);
        return was;
      }
      const el = h('div', { class: 'hud-mark dw-pass', dataset: { key: k } }, make());
      this.points.append(el);
      return { el, id };
    });
    old.forEach((m) => m.el.remove());
    this.run();
  }
  showCard(id: number | null, content?: HTMLElement, avoid: readonly number[] = []): void {
    this.card?.el.remove();
    this.card = id === null || !content ? null : this.hang(id, content, 'hud-card dw-pass', avoid);
    this.run();
  }
  openMenu(id: number, content: HTMLElement): void {
    this.closeMenu();
    this.showCard(null);
    this.menu = this.hang(id, content, 'hud-menu');
    this.run();
    content.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  closeMenu(): void {
    this.menu?.el.remove();
    this.menu = null;
  }
  get menuOpen(): boolean {
    return this.menu !== null;
  }

  private hang(id: number, content: HTMLElement, cls: string, avoid: readonly number[] = []): Card {
    const el = h('div', { class: cls }, content);
    this.cards.append(el);
    return { el, id, avoid };
  }
  private run(): void {
    this.place();
    if (!this.frame && this.busy) this.frame = requestAnimationFrame(this.step);
  }
  private get busy(): boolean {
    return this.marks.length > 0 || !!this.card || !!this.menu;
  }
  private readonly step = (): void => {
    this.frame = 0;
    if (!this.busy) return;
    this.place();
    this.frame = requestAnimationFrame(this.step);
  };

  private place(): void {
    if (!this.busy) return;
    for (const m of this.marks) {
      const p = this.o.screenPos(m.id);
      m.el.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
    }
    const free = this.o.free();
    for (const m of [this.card, this.menu]) {
      if (!m) continue;
      const p = this.o.screenPos(m.id),
        size = { w: m.el.offsetWidth, h: m.el.offsetHeight };
      // the side is chosen once, or a camera that breathes would let it jump
      m.from ??= besidePoint(
        p,
        size,
        22 * (parseFloat(getComputedStyle(this.el).getPropertyValue('--px')) || 2),
        free,
        m.avoid.map((id) => this.o.screenPos(id)),
      );
      const at = keepInside({ x: p.x + m.from.x, y: p.y + m.from.y }, size, free);
      m.el.style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;
    }
  }
  stop(): void {
    cancelAnimationFrame(this.frame);
    this.marks = [];
    this.card = this.menu = null;
    this.el.replaceChildren();
  }
}

/** A land that a single die holds against an enemy next door. */
export const weakMark = (): HTMLElement => h('span', { class: 'hud-weak' }, icon('warning'));
