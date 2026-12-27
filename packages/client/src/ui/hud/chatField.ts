import './chatField.css';
import { cue, h } from '../kit';

export const CHAT_LIMIT = 140;

/** One line to write to the others. Enter sends, Escape closes; both leave it, so the keys belong to the match again. */
export class ChatField {
  private readonly input = h('input', {
    type: 'text',
    maxlength: String(CHAT_LIMIT),
    placeholder: 'Say something…',
    'aria-label': 'Message to all players',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  readonly el = h(
    'form',
    {
      class: 'hud-chat',
      hidden: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        this.send();
      },
    },
    this.input,
  );

  constructor(private readonly onSend: (text: string) => void) {
    this.input.addEventListener('blur', () => {
      if (!this.input.value.trim()) this.close();
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        this.send();
      } else return;
      e.stopPropagation();
    });
  }
  get isOpen(): boolean {
    return !this.el.hidden;
  }
  open(): void {
    this.el.hidden = false;
    this.input.focus();
  }
  close(): void {
    if (this.el.hidden) return;
    this.input.value = '';
    this.el.hidden = true;
    this.input.blur();
  }
  private send(): void {
    const text = this.input.value.trim().slice(0, CHAT_LIMIT);
    if (text) {
      this.onSend(text);
      cue('ui.chat');
    }
    this.close();
  }
}
