import './turnBanner.css';
import type { MoodName } from '../../world/contract';
import { crest, fill, h, icon } from '../kit';
import { tones } from './tones';

export const MOOD_WORDS: Record<MoodName, string> = {
  dawn: 'Dawn',
  day: 'Broad day',
  golden: 'Golden hour',
  dusk: 'Dusk',
  night: 'Night',
  storm: 'Storm',
};

export interface TurnInfo {
  player: number;
  name: string;
  turn: number;
  mine: boolean;
}

/** The head of the rail: whose turn it is, how long the war has lasted, which hour it is, how much time is left. */
export class TurnBanner {
  private readonly name = h('div', { class: 'hud-turn-name' });
  private readonly sub = h('div', { class: 'hud-turn-sub' });
  private readonly clock = h('div', { class: 'hud-turn-clock', hidden: true });
  private readonly shield = h('div', { class: 'hud-turn-crest' });
  readonly el = h(
    'div',
    { class: 'hud-turn', role: 'status' },
    this.shield,
    h('div', { class: 'hud-turn-words' }, this.name, this.sub),
    this.clock,
  );
  private seen = '';
  private info: TurnInfo | null = null;
  private mood: MoodName = 'day';

  update(info: TurnInfo): void {
    const key = JSON.stringify(info);
    if (key === this.seen) return;
    const changed = info.player !== this.info?.player || info.mine !== this.info?.mine;
    this.seen = key;
    this.info = info;
    tones(this.el, info.player);
    this.el.classList.toggle('mine', info.mine);
    fill(this.shield, crest(info.player, { scale: 2 }));
    this.name.textContent = info.mine ? 'Your Turn' : info.name;
    this.words();
    if (changed) {
      this.el.classList.remove('new');
      void this.el.offsetWidth;
      this.el.classList.add('new');
    }
  }
  setMood(mood: MoodName): void {
    this.mood = mood;
    this.words();
  }
  /** Seconds left, null = no limit. */
  setClock(left: number | null): void {
    this.clock.hidden = left === null;
    if (left === null) return;
    if (this.clock.dataset.left === String(left)) return;
    this.clock.dataset.left = String(left);
    fill(this.clock, icon('hourglass'), h('b', {}, left));
    this.clock.classList.toggle('late', left <= 10);
  }
  private words(): void {
    if (this.info) this.sub.textContent = `Turn ${this.info.turn} · ${MOOD_WORDS[this.mood]}`;
  }
}
