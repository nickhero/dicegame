import type { GameStatsSummary, PlayerStats } from '@dicewars/shared';
import { playerCss } from '../../../world/core/ramps';
import { crest, h, icon } from '../../kit';
import type { Ceremony } from './ceremony';

const COLUMNS: readonly { key: keyof PlayerStats; label: string; more?: string; title: string }[] = [
  { key: 'attacksInitiated', label: 'Attacks', title: 'Attacks begun' },
  { key: 'attacksWon', label: 'Won', title: 'Attacks won' },
  { key: 'attacksLost', label: 'Lost', title: 'Attacks lost' },
  { key: 'maxTerritories', label: 'Max', more: ' lands', title: 'Most territories held at once' },
];

/** All players side by side: a number for every value, and a bar that measures it against the best of its column. */
export function compareTable(
  stats: GameStatsSummary,
  names: readonly string[],
  winner: number,
): { el: HTMLElement; reveal(ceremony: Ceremony): void } {
  const ids = [...stats.perPlayer.keys()].sort((a, b) => a - b),
    best = COLUMNS.map((c) => Math.max(1, ...ids.map((id) => stats.perPlayer.get(id)![c.key])));
  const cells: { number: HTMLElement; value: number }[] = [];
  const el = h(
    'table',
    { class: 'result-table' },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { scope: 'col' }, 'Player'),
        COLUMNS.map((c) =>
          h('th', { scope: 'col', title: c.title }, c.label, c.more && h('span', { class: 'more' }, c.more)),
        ),
      ),
    ),
    h(
      'tbody',
      {},
      ids.map((id, row) =>
        h(
          'tr',
          {
            class: id === winner ? 'first' : '',
            style: {
              '--tone': playerCss(id, 4),
              '--tone-light': playerCss(id, 6),
              '--tone-dark': playerCss(id, 2),
              '--row': String(row),
            },
          },
          h(
            'th',
            { scope: 'row', title: nameOf(names, id) },
            h('span', { class: 'who' }, crest(id), h('span', {}, nameOf(names, id)), id === winner && icon('crown')),
          ),
          COLUMNS.map((c, i) => {
            const value = stats.perPlayer.get(id)![c.key],
              number = h('b', {}, value);
            cells.push({ number, value });
            return h('td', {}, number, h('i', { style: { '--share': String(value / best[i]) } }));
          }),
        ),
      ),
    ),
  );
  return {
    el,
    reveal: (ceremony) => {
      el.classList.remove('shown');
      void el.offsetWidth;
      el.classList.add('shown');
      cells.forEach(({ number, value }, i) => ceremony.count(number, value, 700 + i * 25));
    },
  };
}
export const nameOf = (names: readonly string[], id: number): string => names[id] ?? `P${id}`;
