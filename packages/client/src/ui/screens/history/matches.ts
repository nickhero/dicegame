import type { MatchHistoryEntry } from '@dicewars/shared';
import type { UserMatchSummary } from '../../../network/LobbyClient';
import { button, crest, h, icon, type Child } from '../../kit';
import { landHistory } from '../gameOver/landHistory';
import { landPicture } from '../gameOver/landPicture';

/** Day and time as the old book wrote it: 3/14 9:05 */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '-'
    : `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const FULL = 6;

export interface MatchActions {
  replay(): void;
  remove(): void;
}
const actions = (a: MatchActions): HTMLElement =>
  h(
    'td',
    { class: 'acts' },
    h(
      'div',
      {},
      button('Replay', { size: 'small', icon: 'play', onClick: () => a.replay() }),
      button('', {
        size: 'small',
        kind: 'danger',
        icon: 'close',
        title: 'Delete this match',
        onClick: () => a.remove(),
      }),
    ),
  );
/** `full`: the rows share the whole page. */
const ledger = (columns: readonly [string, string?][], rows: Child[], full: boolean): HTMLElement =>
  h(
    'div',
    { class: 'ledger-hold' },
    h(
      'table',
      { class: `ledger ${full ? 'full' : ''}` },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          columns.map(([name, cls]) => h('th', { scope: 'col', class: cls }, name)),
          h('th'),
        ),
      ),
      h('tbody', {}, rows),
    ),
  );

const sketches = new Map<string, string>();
/** The whole match as one small cloth. Drawn once per match. */
function landOf(entry: MatchHistoryEntry): HTMLElement | null {
  if (!sketches.has(entry.id)) {
    const past = landHistory(entry.recording, undefined);
    sketches.set(entry.id, past ? landPicture(past.counts, 84, 18, true) : '');
  }
  const picture = sketches.get(entry.id);
  return picture
    ? h('i', { class: 'ledger-land', title: 'Who held how much of the land', style: { backgroundImage: picture } })
    : null;
}

export function localLedger(
  entries: readonly MatchHistoryEntry[],
  on: (entry: MatchHistoryEntry) => MatchActions,
): HTMLElement {
  return ledger(
    [['Date'], ['Winner'], ['Players'], ['The land'], ['Turns', 'num'], ['Battles', 'num']],
    entries.map((e) =>
      h(
        'tr',
        {},
        h('td', {}, shortDate(e.date)),
        h(
          'td',
          {},
          h('span', { class: 'who', title: e.winnerName }, crest(e.winnerId ?? -1), h('span', {}, e.winnerName)),
        ),
        h(
          'td',
          {},
          h(
            'span',
            { class: 'crests', title: e.playerNames.join(', ') },
            e.playerNames.map((_, i) => crest(i)),
          ),
        ),
        h('td', {}, landOf(e)),
        h('td', { class: 'num' }, e.turnCount),
        h('td', { class: 'num' }, e.totalBattles),
        actions(on(e)),
      ),
    ),
    entries.length >= FULL,
  );
}

export function onlineLedger(
  entries: readonly UserMatchSummary[],
  on: (entry: UserMatchSummary) => MatchActions,
): HTMLElement {
  return ledger(
    [['Date'], ['Result'], ['Players'], ['Turns', 'num']],
    entries.map((e) =>
      h(
        'tr',
        {},
        h('td', {}, shortDate(e.createdAt)),
        h(
          'td',
          {},
          h(
            'span',
            { class: `who ${e.userWon ? 'victory' : 'defeat'}` },
            icon(e.userWon ? 'trophy' : 'skull'),
            h('span', {}, e.userWon ? 'Victory' : 'Defeat'),
          ),
        ),
        h(
          'td',
          {},
          h(
            'span',
            { class: 'crests' },
            Array.from({ length: e.playerCount }, (_, i) => {
              const c = crest(i);
              if (i !== e.userPlayerIndex) c.classList.add('other');
              return c;
            }),
            h('small', {}, `${e.playerCount} Players (Slot ${e.userPlayerIndex + 1})`),
          ),
        ),
        h('td', { class: 'num' }, e.turnCount ?? '-'),
        actions(on(e)),
      ),
    ),
    entries.length >= FULL,
  );
}
