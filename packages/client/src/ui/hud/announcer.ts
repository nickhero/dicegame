import './announcer.css';
import { crest, h } from '../kit';
import { tones } from './tones';

export interface News {
  title: string;
  sub?: string;
  player: number;
  /** For what happens to others: a smaller band that is gone sooner. */ small?: boolean;
}

/** Great news, on a band across the board that is gone again soon. Never in the way of the pointer. */
export class Announcer {
  readonly el = h('div', { class: 'hud-announcer dw-pass', 'aria-live': 'polite' });
  private timer = 0;

  say(n: News): void {
    const band = h(
      'div',
      { class: `hud-band ${n.small ? 'small' : ''}` },
      crest(n.player, { scale: n.small ? 2 : 3 }),
      h('div', {}, h('strong', {}, n.title), n.sub && h('span', {}, n.sub)),
    );
    tones(band, n.player);
    this.el.replaceChildren(band);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.clear(), n.small ? 1900 : 1500);
  }
  clear(): void {
    clearTimeout(this.timer);
    this.el.replaceChildren();
  }
}
