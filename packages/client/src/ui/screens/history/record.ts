import { getAchievementStatus } from '@dicewars/shared';
import type { LeaderboardEntry, UserStats } from '../../../network/LobbyClient';
import { emojiIcon, h, icon, naturalIcon, stat } from '../../kit';
import { shortDate } from './matches';

/** What somebody has done in all their online matches. */
export function recordSheet(name: string, s: UserStats): HTMLElement {
  return h(
    'div',
    { class: 'record' },
    h('h2', { title: name }, name),
    h(
      'div',
      { class: 'record-tiles' },
      stat('Games Played', s.totalGames),
      stat('Victories', s.wins),
      stat('Defeats', s.losses),
      stat('Win Rate', `${s.winRate}%`),
      stat('Avg Turns', s.averageTurnCount),
      stat('Best Win Streak', s.longestWinStreak),
    ),
    s.totalGames > 0 &&
      h(
        'div',
        { class: 'record-balance' },
        h('div', {}, h('span', {}, icon('trophy'), `${s.wins} won`), h('span', {}, `${s.losses} lost`, icon('skull'))),
        h(
          'div',
          { class: 'record-bar', 'aria-hidden': 'true' },
          h('i', { class: 'won', style: { flexGrow: String(s.wins) } }),
          h('i', { class: 'lost', style: { flexGrow: String(s.losses) } }),
        ),
      ),
  );
}

/** The best players of this server. The own line stands out. */
export function ranking(entries: readonly LeaderboardEntry[], me: string | undefined): HTMLElement {
  const best = Math.max(1, ...entries.map((e) => e.wins));
  return h(
    'div',
    { class: 'ledger-hold' },
    h(
      'table',
      { class: 'ranks' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Rank'),
          h('th', { scope: 'col' }, 'Player'),
          h('th', { scope: 'col' }, 'Victories'),
          h('th', { scope: 'col', class: 'num' }, 'Games'),
          h('th', { scope: 'col', class: 'num' }, 'Win Rate'),
        ),
      ),
      h(
        'tbody',
        {},
        entries.map((e, i) =>
          h(
            'tr',
            { class: `${i < 3 ? 'top' : ''} ${e.userId === me ? 'mine' : ''}` },
            h('td', { class: 'place' }, i < 3 ? naturalIcon(i ? 'medal' : 'crown') : null, ` ${i + 1}`),
            h('td', { class: 'name', title: e.displayName }, e.displayName),
            h(
              'td',
              { class: 'wins' },
              h('div', {}, h('b', {}, e.wins), h('i', { style: { '--share': String(e.wins / best) } })),
            ),
            h('td', { class: 'num' }, e.totalGames),
            h('td', { class: 'num' }, `${e.winRate}%`),
          ),
        ),
      ),
    ),
  );
}

export function honours(): HTMLElement {
  const all = getAchievementStatus();
  return h(
    'div',
    { class: 'honours' },
    h('p', {}, `${all.filter((a) => a.unlocked).length} / ${all.length} unlocked`),
    h(
      'ul',
      {},
      all.map(({ def, unlocked, unlockedAt }) =>
        h(
          'li',
          {
            class: `honour ${unlocked ? '' : 'locked'}`,
            title: unlockedAt ? `Unlocked ${shortDate(unlockedAt)}` : 'Not unlocked yet',
          },
          unlocked ? naturalIcon(emojiIcon(def.emoji) ?? 'medal', 2) : icon('lock', { scale: 2 }),
          h(
            'div',
            {},
            h('b', {}, def.name),
            h('p', {}, def.description),
            unlockedAt && h('time', { datetime: unlockedAt }, shortDate(unlockedAt)),
          ),
        ),
      ),
    ),
  );
}
