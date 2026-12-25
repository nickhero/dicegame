import { playerCss, rampCss } from '../../../world/core/ramps';
import { fill, h, icon } from '../../kit';
import { cssUrl, picture } from '../../kit/paint';
import { landPicture } from '../gameOver/landPicture';
import type { Timeline } from './timeline';

/** Room a round number needs, in pixels of the interface. */
const NUMBER = 22;

/** The whole match as one strip: the land of all players over time, the rounds above it, every conquest below it, a skull where somebody fell. */
export class Scrubber {
  private readonly rounds = h('div', { class: 'tp-rounds', 'aria-hidden': 'true' });
  private readonly cloth = h('div', { class: 'tp-cloth' });
  private readonly wins = h('div', { class: 'tp-wins', 'aria-hidden': 'true' });
  private readonly rest = h('i', { class: 'tp-rest' });
  private readonly head = h('i', { class: 'tp-head' });
  private readonly ghost = h('div', { class: 'tp-ghost', hidden: true }, h('span'));
  readonly el = h(
    'div',
    { class: 'tp-scrub', role: 'slider', tabindex: '0', 'aria-label': 'Place in the match', 'aria-valuemin': 0 },
    this.rounds,
    this.cloth,
    this.wins,
    this.rest,
    this.head,
    this.ghost,
  );
  private readonly watch = new ResizeObserver(() => this.paint());
  private painted = 0;
  private frame = 0;
  private wanted = 0;

  constructor(
    private readonly timeline: Timeline,
    private readonly describe: (index: number) => string,
    private readonly onSeek: (index: number) => void,
  ) {
    const { el } = this;
    el.setAttribute('aria-valuemax', String(timeline.length));
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(timeline.length, Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * timeline.length)),
      );
    };
    let held = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      held = true;
      el.setPointerCapture?.(e.pointerId);
      this.seek(at(e));
    });
    el.addEventListener('pointermove', (e) => {
      const i = at(e);
      this.point(i);
      if (held) this.seek(i);
    });
    for (const end of ['pointerup', 'pointercancel'] as const)
      el.addEventListener(end, () => {
        held = false;
      });
    el.addEventListener('pointerleave', () => {
      if (!held) this.ghost.hidden = true;
    });
    this.watch.observe(el);
  }
  dispose(): void {
    this.watch.disconnect();
    cancelAnimationFrame(this.frame);
  }

  update(index: number): void {
    const share = this.share(index);
    this.head.style.left = share;
    this.rest.style.left = share;
    this.el.setAttribute('aria-valuenow', String(index));
    this.el.setAttribute('aria-valuetext', this.describe(index));
  }

  private share(index: number): string {
    return `${(index / Math.max(1, this.timeline.length)) * 100}%`;
  }
  private point(index: number): void {
    this.ghost.hidden = false;
    this.ghost.style.left = this.share(index);
    this.ghost.firstElementChild!.textContent = this.describe(index);
    this.ghost.classList.toggle('late', index > this.timeline.length / 2);
  }
  /** A dragged pointer moves more often than the board can follow. */
  private seek(index: number): void {
    this.wanted = index;
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.onSeek(this.wanted);
      });
  }

  private paint(): void {
    const px = parseFloat(getComputedStyle(this.el).getPropertyValue('--px')) || 2,
      w = Math.round(this.cloth.clientWidth / px),
      height = Math.round(this.cloth.clientHeight / px);
    if (w < 20 || w === this.painted) return;
    this.painted = w;
    const { timeline } = this,
      { steps, length } = timeline;
    this.cloth.style.backgroundImage = landPicture(
      Array.from({ length: length + 1 }, (_, i) => timeline.shares(i)),
      w,
      height,
    );
    this.wins.style.backgroundImage = cssUrl(
      picture(w, 4, (b) => {
        b.rect(0, 0, w, 4, rampCss('ink', 0));
        steps.forEach((s, i) => {
          if (s.action.type === 'attack' && s.action.result.attackerWins) {
            const x = Math.min(w - 1, Math.round(((i + 1) / length) * (w - 1)));
            b.rect(x, 0, 1, 4, playerCss(s.playerId, 5));
          }
        });
      }),
    );
    let free = 0;
    fill(
      this.rounds,
      timeline.rounds.map((r) => {
        const x = (r.step / length) * w,
          big = x >= free && x < w - NUMBER / 2;
        if (big) free = x + NUMBER;
        return h(
          'i',
          { class: big ? 'big' : '', style: { left: this.share(r.step) } },
          big && h('span', {}, r.turnNumber),
        );
      }),
    );
    fill(
      this.cloth,
      steps.map(
        (s, i) =>
          s.out !== undefined &&
          h(
            'span',
            { class: 'tp-fallen', style: { '--at': this.share(i + 1), '--tone': playerCss(s.out, 5) } },
            icon('skull'),
          ),
      ),
    );
  }
}
