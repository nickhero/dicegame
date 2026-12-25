import './landCard.css';
import { POWER_UPS, type GameState } from '@dicewars/shared';
import type { Odds } from '../screens/game/odds';
import { crest, h, icon } from '../kit';
import { oddsView } from './oddsView';
import { tones } from './tones';

export interface LandInfo {
  state: GameState;
  id: number;
  name: string;
  /** False in the fog: nothing but the name is told. */
  visible: boolean;
  /** The local player, to tell friend from foe. */
  player?: number;
  /** When it can be attacked right now. */
  odds?: Odds;
}

/** What the board itself does not say about a land: its name, its ruler, what lies on it, the chance of taking it. */
export function landCard({ state, id, name, visible, player, odds }: LandInfo): HTMLElement {
  const t = state.territories[id],
    head = (sign: HTMLElement, words: string) =>
      h('header', {}, sign, h('div', {}, h('h3', {}, name), h('p', { class: 'hud-land-owner' }, words)));
  if (!visible) return h('div', { class: 'hud-land fogged' }, head(icon('fog'), 'Hidden in the fog'));
  const power = t.powerUp && POWER_UPS[t.powerUp],
    el = h(
      'div',
      { class: 'hud-land' },
      head(crest(t.owner), t.owner === player ? 'Your land' : (state.players[t.owner]?.name ?? 'Unknown')),
      odds && oddsView(odds),
      power &&
        h(
          'p',
          { class: 'hud-land-power' },
          icon(t.powerUp!),
          h('span', {}, h('b', {}, power.label), h('span', {}, ` ${power.description}`)),
        ),
    );
  tones(el, t.owner);
  return el;
}
