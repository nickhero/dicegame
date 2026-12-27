import { ALL_PERSONALITY_TYPES, PERSONALITIES, type GameSetupConfig } from '@dicewars/shared';
import { button, crest, fill, h, select } from '../../kit';
import { inWords, openEditor } from './editor';
import { isPersonality, NEW_CHARACTER, slotCount, type Character, type Seat } from './config';

/** The colours in the order of the seats, as the opponents are called. */
export const COLORS = ['Blue', 'Red', 'Green', 'Yellow', 'Purple', 'Cyan'] as const;
const row = (i: number, name: string, ...rest: (HTMLElement | string | null)[]) =>
  h('li', { class: 'setup-seat', style: { '--i': String(i) } }, crest(i), h('b', {}, name), rest);

/** One row for every opponent of a local match. `changed` is told after every choice. */
export function rivalList(draft: GameSetupConfig, changed: () => void): { el: HTMLElement; refresh(): void } {
  const el = h('ul', { class: 'setup-seats' });
  const about = (slot: number): string => {
    const c = draft.aiPersonalities[slot],
      own = draft.customAIConfigs?.[slot];
    return c === 'custom' ? inWords(own ?? NEW_CHARACTER) : isPersonality(c) ? PERSONALITIES[c].description : '';
  };
  const edit = (slot: number, name: string) =>
    openEditor(name, draft.customAIConfigs?.[slot] ?? NEW_CHARACTER, (p) => {
      (draft.customAIConfigs ??= [])[slot] = p;
      refresh();
      changed();
    });
  const refresh = () => {
    const rows: HTMLElement[] = draft.spectatorMode
      ? []
      : [row(0, 'You', h('span', { class: 'setup-you' }, 'Blue, and always first'))];
    for (let slot = 0; slot < slotCount(draft); slot++) {
      const seat = draft.spectatorMode ? slot : slot + 1,
        own = draft.customAIConfigs?.[slot];
      const pick = select<Character>({
        value: draft.aiPersonalities[slot] ?? 'random',
        options: [
          { value: 'random', label: 'Random' },
          ...ALL_PERSONALITY_TYPES.map((t) => ({ value: t as Character, label: PERSONALITIES[t].label })),
          {
            value: 'custom',
            label: own && draft.aiPersonalities[slot] === 'custom' && own.name !== 'Custom' ? own.name : 'Custom',
          },
        ],
        onChange: (c) => {
          draft.aiPersonalities[slot] = c;
          if (c === 'custom') (draft.customAIConfigs ??= [])[slot] ??= { ...NEW_CHARACTER };
          refresh();
          changed();
          el.querySelectorAll('select')[slot]?.focus();
          if (c === 'custom') edit(slot, COLORS[seat]);
        },
      });
      pick.el.querySelector('select')!.setAttribute('aria-label', `Character of ${COLORS[seat]}`);
      rows.push(
        row(
          seat,
          COLORS[seat],
          pick.el,
          draft.aiPersonalities[slot] === 'custom'
            ? button('', { icon: 'settings', title: 'Shape this character', onClick: () => edit(slot, COLORS[seat]) })
            : null,
          about(slot) ? h('p', {}, about(slot)) : null,
        ),
      );
    }
    fill(el, rows);
  };
  refresh();
  return { el, refresh };
}

/** The chairs of an online game: free for a person, or taken by a computer. */
export function seatList(draft: GameSetupConfig, seats: Seat[]): { el: HTMLElement; refresh(): void } {
  const el = h('ul', { class: 'setup-seats' });
  const refresh = () =>
    fill(
      el,
      row(0, 'You', h('span', { class: 'setup-you' }, 'Host')),
      Array.from({ length: draft.playerCount - 1 }, (_, i) => {
        const pick = select<Seat>({
          value: (seats[i] ??= 'open'),
          options: [
            { value: 'open', label: 'Open for a player' },
            { value: 'random', label: 'Computer: random' },
            ...ALL_PERSONALITY_TYPES.map((t) => ({
              value: t as Seat,
              label: `Computer: ${PERSONALITIES[t].label.toLowerCase()}`,
            })),
          ],
          onChange: (s) => {
            seats[i] = s;
          },
        });
        pick.el.querySelector('select')!.setAttribute('aria-label', `Chair ${i + 2}`);
        return row(i + 1, `Chair ${i + 2}`, pick.el);
      }),
    );
  refresh();
  return { el, refresh };
}
