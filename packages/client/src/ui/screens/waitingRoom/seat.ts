import { PERSONALITIES, type PersonalityType } from '@dicewars/shared';
import { playerCss } from '../../../world/core/ramps';
import { crest, h, icon } from '../../kit';
import type { Seat } from './room';

const mood = (seat: Seat): string =>
  seat.personality ? (PERSONALITIES[seat.personality as PersonalityType]?.label ?? seat.personality) : '';

/** A place at the table: whose colours stand there, and whether they are ready for the match. */
export function seatCard(index: number, seat: Seat | undefined, o: { mine: boolean; host: boolean }): HTMLElement {
  const tones = {
    '--tone': playerCss(index, 4),
    '--tone-dark': playerCss(index, 1),
    '--tone-deep': playerCss(index, 2),
    '--tone-light': playerCss(index, 6),
  };
  if (!seat)
    return h(
      'li',
      { class: 'seat empty', style: tones },
      h('div', { class: 'seat-cloth' }, crest(index, { scale: 3 })),
      h(
        'div',
        { class: 'seat-plate' },
        h('b', {}, 'Empty seat'),
        h('span', { class: 'seat-state' }, 'Waiting for player...'),
      ),
    );
  const state = seat.isAI
    ? { text: mood(seat) || 'Computer', icon: 'robot' as const, cls: 'ai' }
    : seat.ready
      ? { text: 'Ready', icon: 'check' as const, cls: 'yes' }
      : { text: 'Not ready', icon: 'hourglass' as const, cls: 'no' };
  return h(
    'li',
    {
      class: `seat ${state.cls} ${o.mine ? 'mine' : ''}`,
      style: tones,
      title: `${seat.name}${o.mine ? ' (you)' : ''}: ${state.text}`,
    },
    h(
      'div',
      { class: 'seat-cloth' },
      crest(index, { scale: 3 }),
      o.host && h('span', { class: 'seat-crown', title: 'Host' }, icon('crown')),
    ),
    h(
      'div',
      { class: 'seat-plate' },
      h('b', {}, seat.name),
      h('span', { class: 'seat-state' }, icon(state.icon), state.text),
    ),
  );
}
