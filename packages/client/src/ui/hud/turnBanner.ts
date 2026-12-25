import './turnBanner.css';
import type { MoodName } from '../../world/contract';
import { playerCss } from '../../world/core/ramps';
import { crest, fill, h, icon } from '../kit';
import { cloth } from './cloth';
import { MOOD_WORDS, skyDial } from './skyDial';

export interface TurnInfo {
  player: number;
  name: string;
  turn: number;
  mine: boolean;
}

/** Hangs from the top of the window: whose turn it is, how long the war has lasted, what the sky says. */
export class TurnBanner {
  private readonly name = h('div', { class: 'hud-turn-name' });
  private readonly sub = h('div', { class: 'hud-turn-sub' });
  private readonly sky = h('div', { class: 'hud-turn-sky' });
  private readonly clock = h('div', { class: 'hud-turn-clock', hidden: true });
  private readonly shield = h('div', { class: 'hud-turn-crest' });
  private readonly cloth = h(
    'div',
    {},
    this.shield,
    h('div', { class: 'hud-turn-words' }, this.name, this.sub),
    this.clock,
  );
  readonly el = h('div', { class: 'hud-turn', role: 'status' }, this.cloth, this.sky);
  private seen = '';
  private info: TurnInfo | null = null;
  private mood: MoodName = 'day';

  constructor() {
    fill(this.sky, skyDial(this.mood));
  }

  update(info: TurnInfo): void {
    const key = JSON.stringify(info);
    if (key === this.seen) return;
    const changed = info.player !== this.info?.player || info.mine !== this.info?.mine;
    this.seen = key;
    this.info = info;
    this.cloth.className = `hud-turn-cloth ${cloth(info.player)} ${info.mine ? 'mine' : ''}`;
    this.cloth.style.setProperty('--tone-light', playerCss(info.player, 6));
    fill(this.shield, crest(info.player, { scale: 2 }));
    this.name.textContent = info.mine ? 'Your Turn' : info.name;
    this.words();
    if (changed) {
      this.cloth.classList.remove('drop');
      void this.cloth.offsetWidth;
      this.cloth.classList.add('drop');
    }
  }
  setMood(mood: MoodName): void {
    if (mood === this.mood) return;
    this.mood = mood;
    fill(this.sky, skyDial(mood));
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
