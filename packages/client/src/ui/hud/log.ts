import './log.css';
import { h, rich } from '../kit';

const MAX_LINES = 150;
const NEUTRAL = 0xcccccc;
/** Lines in this colour open a new turn. */
const HEADING = 0xffffff;

/** The chronicle of a match. New lines come in at the bottom; whoever has scrolled up to read is left in peace. */
export class EventLog {
  private readonly list = h('ol', { class: 'hud-log-list', role: 'log', 'aria-label': 'Chronicle', tabindex: '0' });
  readonly el = h('div', { class: 'hud-log' }, this.list);

  add(text: string, color = NEUTRAL): void {
    const { list } = this,
      atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 50;
    list.append(
      h(
        'li',
        {
          class: color === HEADING ? 'hud-log-turn' : '',
          style: { '--mark': `#${(color & 0xffffff).toString(16).padStart(6, '0')}` },
        },
        rich(text),
      ),
    );
    while (list.childElementCount > MAX_LINES) list.firstElementChild!.remove();
    if (atEnd) list.scrollTop = list.scrollHeight;
  }
  toEnd(): void {
    this.list.scrollTop = this.list.scrollHeight;
  }
  clear(): void {
    this.list.replaceChildren();
  }
}
