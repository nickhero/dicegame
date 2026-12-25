import './chartPanel.css';
import type { Chart, ChartView } from '../../world/contract';
import { playerCss, rampCss } from '../../world/core/ramps';
import { button, h } from '../kit';

/** Seconds a land lights up on the small map when something happens there. */
const PING = 0.9;

/** The board in small, in a corner of the board: where one is, where something happens, and the way there. */
export class ChartPanel {
  private readonly sheet = h('canvas', {});
  private readonly frame = h('i', {});
  private readonly map = h('div', { class: 'hud-chart-map', 'aria-hidden': 'true' }, this.sheet, this.frame);
  private readonly wholeButton: HTMLButtonElement;
  readonly el: HTMLElement;
  private drawn: Chart | null = null;
  private colors: readonly string[] = [];
  private readonly lit = new Map<number, number>();
  private seen = '';
  private loop = 0;

  constructor(private readonly view: ChartView) {
    this.wholeButton = button('', { icon: 'map', title: 'Whole map (0)', onClick: () => view.toggleWhole() });
    this.el = h(
      'div',
      { class: 'hud-chart' },
      this.map,
      h(
        'div',
        { class: 'hud-chart-keys' },
        button('', { icon: 'minus', title: 'Farther (−, wheel)', onClick: () => view.zoomBy(1 / 1.35) }),
        button('', { icon: 'plus', title: 'Nearer (+, wheel)', onClick: () => view.zoomBy(1.35) }),
        this.wholeButton,
      ),
    );
    const go = (e: PointerEvent) => {
      const b = this.map.getBoundingClientRect();
      view.moveTo((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
    };
    this.map.addEventListener('pointerdown', (e) => {
      this.map.setPointerCapture(e.pointerId);
      go(e);
    });
    this.map.addEventListener('pointermove', (e) => {
      if (this.map.hasPointerCapture(e.pointerId)) go(e);
    });
    this.map.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        view.zoomBy(Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) * 0.0018));
      },
      { passive: false },
    );
  }

  start(): void {
    this.stop();
    const step = () => {
      this.loop = requestAnimationFrame(step);
      this.follow();
    };
    step();
  }
  stop(): void {
    cancelAnimationFrame(this.loop);
  }

  /** Who holds which land, by index; null = hidden in the fog. */
  update(owners: readonly (number | null)[]): void {
    const colors = owners.map((p) => (p === null ? rampCss('slate', 2) : playerCss(p, 4)));
    if (this.drawn === this.view.chart() && colors.every((c, i) => c === this.colors[i])) return;
    this.colors = colors;
    this.draw();
  }
  /** Something happens there. */
  ping(...lands: number[]): void {
    for (const id of lands) this.lit.set(id, performance.now() + PING * 1000);
    this.draw();
  }

  private follow(): void {
    const f = this.view.framed(),
      now = performance.now(),
      over = [...this.lit].filter(([, end]) => end < now);
    if (this.view.chart() !== this.drawn) this.draw();
    if (over.length) {
      for (const [id] of over) this.lit.delete(id);
      this.draw();
    }
    const part = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`,
      key = f ? `${part(f.y)} ${part(1 - f.x - f.w)} ${part(1 - f.y - f.h)} ${part(f.x)}` : 'whole';
    if (key === this.seen) return;
    this.seen = key;
    this.el.classList.toggle('whole', !f);
    this.wholeButton.title = f ? 'Whole map (0)' : 'Back to your lands (0)';
    if (f) this.frame.style.inset = key;
  }

  private draw(): void {
    const chart = (this.drawn = this.view.chart());
    if (!chart) return;
    const { ids, cols, rows } = chart,
      c = this.sheet.getContext('2d');
    this.sheet.width = cols;
    this.sheet.height = rows;
    this.map.style.setProperty('--cols', String(cols));
    this.map.style.setProperty('--rows', String(rows));
    if (!c) return;
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k];
      // a tile keeps away from what lies east and south of it
      if (id < 0 || ids[k + 1] !== id || ids[k + cols] !== id) continue;
      c.fillStyle = this.lit.has(id) ? '#fff6de' : (this.colors[id] ?? rampCss('slate', 2));
      c.fillRect(k % cols, Math.floor(k / cols), 1, 1);
    }
  }
}
