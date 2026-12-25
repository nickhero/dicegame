import './announcer.css';
import { crest, h } from '../kit';
import { cloth } from './cloth';

export interface News {
  title: string;
  sub?: string;
  player: number;
  /** For what happens to others: a smaller band that is gone sooner. */ small?: boolean;
}

/** Great news, on a banner that sweeps over the board and is gone again. Never in the way of the pointer. */
export class Announcer {
  readonly el = h('div', { class: 'hud-announcer dw-pass', 'aria-live': 'polite' });
  private timer = 0;

  say(n: News): void {
    const band = h(
      'div',
      { class: `hud-band ${cloth(n.player)} ${n.small ? 'small' : ''}` },
      crest(n.player, { scale: n.small ? 2 : 3 }),
      h('div', {}, h('strong', {}, n.title), n.sub && h('span', {}, n.sub)),
    );
    this.el.replaceChildren(band);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.clear(), n.small ? 1900 : 1500);
  }
  clear(): void {
    clearTimeout(this.timer);
    this.el.replaceChildren();
  }
}
