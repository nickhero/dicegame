import './landCard.css';
import { POWER_UPS, type GameState } from '@dicewars/shared';
import { playerCss } from '../../world/core/ramps';
import type { Odds } from '../screens/game/odds';
import { crest, h, icon } from '../kit';
import { oddsView } from './oddsView';

export interface LandInfo {
  state: GameState;
  id: number;
  name: string;
  /** False in the fog: nothing but the name is told. */
  visible: boolean;
  /** The local player, to tell friend from foe. */
  player?: number;
  /** When it can be attacked right now. */
  attack?: { from: number; odds: Odds };
}

/** Everything about one land, as far as the player may know. */
export function landCard({ state, id, name, visible, player, attack }: LandInfo): HTMLElement {
  const t = state.territories[id];
  if (!visible)
    return h(
      'div',
      { class: 'hud-land fogged' },
      h('header', {}, icon('fog', { scale: 2 }), h('div', {}, h('h3', {}, name), h('p', {}, 'Hidden in the fog'))),
    );
  const near = t.neighbors.map((n) => state.territories[n]).filter(Boolean),
    hostile = near.filter((n) => n.owner !== t.owner).length,
    power = t.powerUp && POWER_UPS[t.powerUp];
  return h(
    'div',
    { class: 'hud-land', style: { '--tone': playerCss(t.owner, 4), '--tone-light': playerCss(t.owner, 6) } },
    h(
      'header',
      {},
      crest(t.owner, { scale: 2 }),
      h(
        'div',
        {},
        h('h3', {}, name),
        h(
          'p',
          { class: 'hud-land-owner' },
          t.owner === player ? 'Your land' : (state.players[t.owner]?.name ?? 'Unknown'),
        ),
      ),
    ),
    !attack &&
      h(
        'ul',
        {},
        h('li', {}, icon('die'), `${t.dice} ${t.dice === 1 ? 'die' : 'dice'}`),
        h(
          'li',
          {},
          icon('map'),
          `${near.length} ${near.length === 1 ? 'neighbour' : 'neighbours'}${hostile ? `, ${hostile} hostile` : ''}`,
        ),
      ),
    power &&
      h(
        'p',
        { class: 'hud-land-power' },
        icon(t.powerUp!),
        h('span', {}, h('b', {}, power.label), ` ${power.description}`),
      ),
    attack && oddsView(attack.odds, state.territories[attack.from].owner, t.owner),
  );
}
