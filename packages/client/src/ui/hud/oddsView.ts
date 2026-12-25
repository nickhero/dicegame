import './odds.css';
import type { Odds } from '../screens/game/odds';
import { playerCss } from '../../world/core/ramps';
import { h, icon } from '../kit';

const row = (player: number, dice: number, extra: HTMLElement | false): HTMLElement =>
  h(
    'div',
    {
      class: 'hud-odds-row',
      style: {
        '--tone': playerCss(player, 4),
        '--tone-dark': playerCss(player, 2),
        '--tone-light': playerCss(player, 6),
      },
    },
    h('b', {}, dice),
    h(
      'span',
      { class: 'hud-odds-dice' },
      Array.from({ length: Math.min(12, dice) }, () => h('i')),
    ),
    extra,
  );

/** The chance of an attack: the dice of both sides against each other, and what comes of it. */
export function oddsView(o: Odds, attacker: number, defender: number): HTMLElement {
  return h(
    'div',
    { class: `hud-odds ${o.tone}` },
    h(
      'div',
      { class: 'hud-odds-head' },
      h('strong', {}, `${o.percent}%`),
      h('span', {}, h('small', {}, 'to win'), h('em', {}, o.word)),
    ),
    h('div', {
      class: 'hud-odds-meter',
      style: { '--chance': String(o.percent / 100) },
      role: 'img',
      'aria-label': `${o.percent} percent`,
    }),
    row(
      attacker,
      o.attacker.dice,
      o.attacker.extra > 0 && h('span', { class: 'hud-odds-extra' }, icon('charge'), `+${o.attacker.extra}`),
    ),
    row(
      defender,
      o.defender.dice,
      o.defender.bonus > 0 && h('span', { class: 'hud-odds-extra' }, icon('shield'), `+${o.defender.bonus}`),
    ),
  );
}
/** The same in short, for every land that can be attacked. */
export const oddsChip = (o: Odds): HTMLElement => h('span', { class: `hud-odds-chip ${o.tone}` }, `${o.percent}%`);
