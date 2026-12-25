import './chroniclePanel.css';
import { button, h, rich } from '../kit';
import { ChatField } from './chatField';
import { EventLog } from './log';

const KEY = 'dicewars_chronicle';
const WHISPERS = 4;

/**
 * The chronicle in its corner. Closed, only the latest lines float over the sea and fade; open, everything can be read.
 * Online the field for messages belongs to it.
 */
export class ChroniclePanel {
  private readonly log = new EventLog();
  private readonly whispers = h('ol', { class: 'hud-whispers dw-pass', 'aria-hidden': 'true' });
  private readonly toggleButton = button('Chronicle', {
    icon: 'scroll',
    size: 'small',
    title: 'Everything that happened (L)',
    class: 'hud-chronicle-toggle',
    cue: 'ui.toggle',
    onClick: () => this.toggle(),
  });
  readonly chat: ChatField | null;
  readonly el: HTMLElement;
  open = false;

  constructor(o: { onChat?: (text: string) => void } = {}) {
    this.chat = o.onChat ? new ChatField(o.onChat) : null;
    const say =
      this.chat &&
      button('Chat', {
        icon: 'chat',
        size: 'small',
        title: 'Write to the others (Enter)',
        onClick: () => this.chat!.open(),
      });
    this.el = h(
      'div',
      { class: 'hud-chronicle dw-pass' },
      this.whispers,
      this.log.el,
      this.chat?.el,
      h('div', { class: 'hud-chronicle-foot dw-pass' }, this.toggleButton, say),
    );
    let was = false;
    try {
      was = localStorage.getItem(KEY) === '1';
    } catch {
      /* closed then */
    }
    this.set(was);
  }

  add(text: string, color: number): void {
    this.log.add(text, color);
    this.whispers.append(
      h('li', { style: { '--mark': `#${(color & 0xffffff).toString(16).padStart(6, '0')}` } }, rich(text)),
    );
    while (this.whispers.childElementCount > WHISPERS) this.whispers.firstElementChild!.remove();
  }
  toggle(): void {
    this.set(!this.open);
    try {
      localStorage.setItem(KEY, this.open ? '1' : '0');
    } catch {
      /* for this visit only */
    }
  }
  private set(open: boolean): void {
    this.open = open;
    this.el.classList.toggle('open', open);
    this.toggleButton.classList.toggle('held', open);
    this.toggleButton.setAttribute('aria-expanded', String(open));
    if (open) this.log.toEnd();
  }
}
