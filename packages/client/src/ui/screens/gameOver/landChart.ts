import { crest, fill, h } from '../../kit';
import type { LandHistory } from './landHistory';
import { bandsOf, landPicture, momentAt } from './landPicture';

const CREST = { w: 13, h: 15 };

/** Who held how much of the land when. The numbers below belong to the moment the line stands at; without a pointer that is the end. */
export class LandChart {
  private readonly cloth = h('div', { class: 'land-cloth fresh' });
  private readonly line = h('i', { class: 'land-line', hidden: true });
  private readonly key = h('ul', { class: 'land-key', 'aria-live': 'polite' });
  private readonly when = h('b', { class: 'land-when' });
  private readonly field = h(
    'div',
    { class: 'land-field', role: 'slider', tabindex: '0', 'aria-label': 'Moment of the match', 'aria-valuemin': 0 },
    this.cloth,
    this.line,
  );
  readonly el = h(
    'figure',
    { class: 'land-chart' },
    h('figcaption', {}, h('span', {}, 'Territories Over Time'), this.when),
    this.field,
    this.key,
  );
  private readonly watch = new ResizeObserver(() => this.paint());
  private painted = '';
  private at: number;

  constructor(
    private readonly history: LandHistory,
    private readonly names: readonly string[],
    private readonly endRound: number,
  ) {
    this.at = history.counts.length - 1;
    this.field.setAttribute('aria-valuemax', String(this.at));
    const f = this.field;
    this.cloth.addEventListener('animationend', () => this.cloth.classList.remove('fresh'));
    this.watch.observe(f);
    this.show(this.at, false);
    f.addEventListener('pointermove', (e) => {
      const r = f.getBoundingClientRect();
      this.show(momentAt((e.clientX - r.left) / Math.max(1, r.width), history.counts.length));
    });
    f.addEventListener('pointerleave', () => this.show(history.counts.length - 1, false));
    f.addEventListener('blur', () => this.show(history.counts.length - 1, false));
    f.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, Home: -1e6, End: 1e6 }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      this.show(this.at + by);
    });
  }
  dispose(): void {
    this.watch.disconnect();
  }

  private show(moment: number, line = true): void {
    const { counts, rounds } = this.history,
      last = counts.length - 1;
    this.at = Math.max(0, Math.min(last, moment));
    const now = counts[this.at];
    this.line.hidden = !line;
    this.line.style.left = `${(this.at / last) * 100}%`;
    const text =
      this.at === last
        ? `Turn ${this.endRound} (end)`
        : rounds
          ? this.at === 0
            ? 'At the start'
            : `Turn ${rounds[this.at]}`
          : '';
    this.when.textContent = text;
    this.field.setAttribute('aria-valuenow', String(this.at));
    this.field.setAttribute('aria-valuetext', `${text}: ${now.map((n, p) => `${this.names[p]} ${n}`).join(', ')}`);
    fill(
      this.key,
      now.map((n, p) => h('li', { class: n ? '' : 'none', title: this.names[p] }, crest(p), n)),
    );
  }

  /** Painted for the size it has, with everybody's sign where their band is widest. */
  private paint(): void {
    const px = parseFloat(getComputedStyle(this.field).getPropertyValue('--px')) || 2,
      w = Math.round(this.field.clientWidth / px),
      height = Math.round(this.field.clientHeight / px),
      key = `${w}x${height}`;
    if (w < 8 || height < 8 || key === this.painted) return;
    this.painted = key;
    const { counts } = this.history;
    this.cloth.style.backgroundImage = landPicture(counts, w, height);
    const best = counts[0].map(() => ({ size: CREST.h + 3, x: -1, y: 0 }));
    for (let x = CREST.w; x < w - CREST.w; x += 3) {
      const here = [x - 7, x, x + 7].map((c) => bandsOf(counts[momentAt(c / (w - 1), counts.length)], height));
      best.forEach((b, p) => {
        const top = Math.max(...here.map((k) => k[p].top)),
          end = Math.min(...here.map((k) => k[p].top + k[p].size));
        if (end - top > b.size) Object.assign(b, { size: end - top, x, y: Math.round((top + end) / 2) });
      });
    }
    fill(
      this.cloth,
      best.map((b, p) => {
        if (b.x < 0) return null;
        const c = crest(p);
        c.style.left = `calc(var(--px) * ${b.x - 6})`;
        c.style.top = `calc(var(--px) * ${b.y - 8})`;
        return c;
      }),
    );
  }
}
