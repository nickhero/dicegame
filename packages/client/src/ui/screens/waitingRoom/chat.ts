import { playerCss } from '../../../world/core/ramps';
import { button, cue, h, icon, panel, rich, textField } from '../../kit';
import type { ChatLine } from './room';
import { chatText, clock } from './chatText';

const MAX_LINES = 60;
export const CHAT_LENGTH = 140;

/** Talk before the match, with who came and went in between. */
export class RoomChat {
  private readonly list = h('ol', { class: 'chat-list', role: 'log', 'aria-label': 'Room chat', tabindex: '0' });
  private readonly field = textField({
    placeholder: 'Say something...',
    maxLength: CHAT_LENGTH,
    onEnter: () => this.send(),
  });
  readonly el: HTMLElement;
  constructor(private readonly onSend: (text: string) => void) {
    this.el = panel(
      { class: 'room-chat', title: 'Room Chat' },
      this.list,
      h(
        'div',
        { class: 'chat-entry' },
        this.field.el,
        button('', { icon: 'chat', title: 'Send', kind: 'primary', onClick: () => this.send() }),
      ),
    );
  }
  get focused(): boolean {
    return document.activeElement === this.field.input;
  }
  focus(): void {
    this.field.input.focus();
  }
  blur(): void {
    this.field.input.blur();
  }

  add(line: ChatLine, own: boolean): void {
    const tone = line.playerIndex >= 0 ? playerCss(line.playerIndex, 5) : '#f8d057';
    this.put(
      h(
        'li',
        { class: own ? 'own' : '' },
        h('time', {}, clock(line.timestamp)),
        h('b', { style: { color: tone } }, line.senderName),
        h('span', {}, chatText(line.message)),
      ),
    );
    if (!own) cue('ui.chat');
  }
  /** Something that happened at the table. */
  note(text: string): void {
    this.put(h('li', { class: 'note' }, icon('info'), rich(text)));
  }

  private put(el: HTMLElement): void {
    const { list } = this,
      atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.append(el);
    while (list.childElementCount > MAX_LINES) list.firstElementChild!.remove();
    if (atEnd) list.scrollTop = list.scrollHeight;
  }
  private send(): void {
    const text = this.field.get().trim();
    if (!text) return;
    this.onSend(text);
    this.field.set('');
  }
}
