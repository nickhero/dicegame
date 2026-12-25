import './actions.css';
import { button, fill, h, keycap } from '../kit';

export interface ActionsState {
  mine: boolean;
  acting: boolean;
  canUndo: boolean;
  /** Nothing on the board can attack any more. */ spent: boolean;
  /** Lands that a single die holds. */ weak: number;
  /** New dice at the end of the turn: the largest connected group. */ gain: number;
}

/** What the player whose turn it is can do besides attacking. */
export class Actions {
  private readonly undo: HTMLButtonElement;
  private readonly end: HTMLButtonElement;
  private readonly warn = h('p', { class: 'hud-actions-warn' });
  private readonly gain = h('b', {});
  /** The same in short on the button, where there is no line for it. */
  private readonly plus = h('span', { class: 'hud-end-gain' });
  readonly el: HTMLElement;
  constructor(on: {
    undo(): void;
    endTurn(): void;
    /** The pointer is over End Turn: the board shows what would be left open. */ consider(on: boolean): void;
  }) {
    this.undo = button('', { icon: 'undo', title: 'Undo (Z)', class: 'hud-undo', cue: 'board.undo', onClick: on.undo });
    this.end = button('End Turn', {
      kind: 'primary',
      size: 'large',
      icon: 'end-turn',
      hotkey: 'E',
      class: 'hud-end',
      onClick: on.endTurn,
    });
    this.end.querySelector('kbd')?.before(this.plus);
    for (const [type, over] of [
      ['pointerenter', true],
      ['pointerleave', false],
      ['focus', true],
      ['blur', false],
    ] as const)
      this.end.addEventListener(type, () => on.consider(over));
    this.el = h(
      'div',
      { class: 'hud-actions dw-pass', hidden: true },
      this.warn,
      h('p', { class: 'hud-actions-gain' }, 'Largest group', this.gain),
      this.undo,
      this.end,
    );
  }
  update(s: ActionsState): void {
    this.el.hidden = !s.mine;
    this.gain.textContent = `+${s.gain} ${s.gain === 1 ? 'die' : 'dice'}`;
    this.plus.textContent = `+${s.gain}`;
    this.undo.hidden = !s.canUndo;
    this.undo.disabled = this.end.disabled = !s.acting;
    this.end.classList.toggle('call', s.acting && s.spent);
    this.warn.textContent = s.acting && s.weak ? `${s.weak} weak ${s.weak === 1 ? 'border' : 'borders'}` : '';
  }
}

/** One line that says what can be done now. */
export class StatusLine {
  private readonly text = h('span', {});
  private readonly key = h('span', { class: 'hud-status-key' });
  readonly el = h('p', { class: 'hud-status dw-pass', role: 'status' }, this.text, this.key);
  private seen = '';
  set(text: string, hint?: { key: string; text: string }): void {
    const key = `${text}|${hint?.key}|${hint?.text}`;
    if (key === this.seen) return;
    this.seen = key;
    this.text.textContent = text;
    fill(this.key, hint && [keycap(hint.key), hint.text]);
    this.el.classList.remove('new');
    void this.el.offsetWidth;
    this.el.classList.add('new');
  }
}
