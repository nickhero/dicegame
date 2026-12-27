import './odds.css';
import type { Odds } from '../screens/game/odds';
import { h, icon } from '../kit';

/** The chance of an attack, and what lies in the scales besides the dice that can be seen. */
export function oddsView(o: Odds): HTMLElement {
  return h(
    'div',
    { class: `hud-odds ${o.tone}` },
    h('p', {}, h('strong', {}, `${o.percent}%`), h('em', {}, o.word)),
    h('div', {
      class: 'hud-odds-meter',
      style: { '--chance': String(o.percent / 100) },
      role: 'img',
      'aria-label': `${o.percent} percent`,
    }),
    o.attacker.extra > 0 &&
      h('span', { class: 'hud-odds-extra' }, icon('charge'), `You throw ${o.attacker.extra} more dice`),
    o.defender.bonus > 0 && h('span', { class: 'hud-odds-extra' }, icon('shield'), `They add ${o.defender.bonus}`),
  );
}
/** The same in short, for every land that can be attacked. */
export const oddsChip = (o: Odds): HTMLElement =>
  h(
    'span',
    { class: `hud-odds-chip ${o.tone}`, style: { '--chance': String(o.percent / 100) } },
    String(o.percent),
    h('i', {}, '%'),
  );
