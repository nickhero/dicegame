import type { NewAchievement } from '../../../app/routes';
import { cue, emojiIcon, h, icon, naturalIcon } from '../../kit';
import type { Ceremony } from './ceremony';

/** Milliseconds between two achievements, and when there are many. */
const STEP = 700,
  BRIEF = 350,
  MANY = 4;

/** New achievements: one after the other takes its place on the shelf, beside the picture and never over it. */
export function awards(all: readonly NewAchievement[]): {
  shelf: HTMLElement | null;
  reveal(ceremony: Ceremony, from: number): void;
} {
  if (!all.length) return { shelf: null, reveal: () => {} };
  const step = all.length < MANY ? STEP : BRIEF;
  const places = all.map((a) =>
    h(
      'li',
      { class: 'award', title: a.description },
      naturalIcon(emojiIcon(a.emoji) ?? 'medal', 2),
      h('span', {}, h('b', {}, a.name), h('small', {}, a.description)),
    ),
  );
  const shelf = h(
    'section',
    { class: `award-shelf ${all.length > 2 ? 'many' : 'few'}`, 'aria-live': 'polite' },
    h(
      'h2',
      {},
      icon('trophy'),
      h('span', {}, all.length === 1 ? 'Achievement' : 'Achievements', h('span', { class: 'more' }, ' Unlocked!')),
    ),
    h('ul', {}, places),
  );
  return {
    shelf,
    reveal: (ceremony, from) =>
      places.forEach((place, i) =>
        ceremony.at(from + i * step, () => {
          place.classList.add('won');
          cue('ui.achievement');
        }),
      ),
  };
}
