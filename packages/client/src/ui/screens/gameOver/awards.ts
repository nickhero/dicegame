import type { NewAchievement } from '../../../app/routes';
import { cue, emojiIcon, h, icon, naturalIcon, panel } from '../../kit';
import type { Ceremony } from './ceremony';

/** How long a card stays, and how long when there are many. */
const HOLD = 1500,
  BRIEF = 950,
  MANY = 4;
const picture = (a: NewAchievement, scale: number): HTMLElement => naturalIcon(emojiIcon(a.emoji) ?? 'medal', scale);

/** New achievements: each one gets its moment in the middle of the picture, then takes its place on the shelf. */
export function awards(all: readonly NewAchievement[]): {
  shelf: HTMLElement | null;
  stage: HTMLElement;
  reveal(ceremony: Ceremony, from: number): void;
} {
  const stage = h('div', { class: 'award-stage', 'aria-live': 'polite' });
  if (!all.length) return { shelf: null, stage, reveal: () => {} };
  const hold = all.length < MANY ? HOLD : BRIEF,
    step = hold + 300;
  const places = all.map((a) =>
    h(
      'li',
      { class: 'award', title: a.description },
      picture(a, 2),
      h('span', {}, h('b', {}, a.name), h('small', {}, a.description)),
    ),
  );
  const shelf = h(
    'section',
    { class: `award-shelf ${all.length > 2 ? 'many' : 'few'}` },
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
    stage,
    reveal: (ceremony, from) =>
      all.forEach((a, i) => {
        const card = h(
          'div',
          { class: 'award-card' },
          panel(
            { kind: 'parchment' },
            h('small', {}, 'Achievement Unlocked!'),
            picture(a, 4),
            h('h2', {}, a.name),
            h('p', {}, a.description),
          ),
        );
        let shown = false;
        ceremony.at(from + i * step, () => {
          shown = true;
          stage.replaceChildren(card);
          cue('ui.achievement');
        });
        ceremony.at(from + i * step + hold, () => {
          if (shown) card.classList.add('gone');
          places[i].classList.add('won');
          if (i === all.length - 1) ceremony.at(260, () => stage.replaceChildren());
        });
      }),
  };
}
