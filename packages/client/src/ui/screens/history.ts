import './history/history.css';
import { clearHistory, deleteMatch, loadHistory } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { button, confirm, cue, emptyState, fill, h, panel, spinner, tabs, toast, type IconName } from '../kit';
import { localLedger, onlineLedger } from './history/matches';
import { honours, ranking, recordSheet } from './history/record';
import { nameplate, page } from './lobby/page';
import { sentToLogin } from './login/expired';
import { isRecording } from './replay/timeline';

type Tab = 'local' | 'online' | 'statistics' | 'leaderboard' | 'achievements';
const TABS: readonly { value: Tab; label: string; icon: IconName }[] = [
  { value: 'local', label: 'Local', icon: 'scroll' },
  { value: 'online', label: 'Online', icon: 'globe' },
  { value: 'statistics', label: 'Statistics', icon: 'medal' },
  { value: 'leaderboard', label: 'Leaderboard', icon: 'crown' },
  { value: 'achievements', label: 'Achievements', icon: 'trophy' },
];
const ROWS = 7,
  PLACES = 50;

export const historyScreen: ScreenFactory<'history'> = (app, { fromLobby, tab: wanted }) => {
  let tab: Tab = TABS.some((t) => t.value === wanted) ? (wanted as Tab) : fromLobby ? 'online' : 'local',
    pages = { local: 0, online: 0 },
    request = 0;
  const sheet = panel({ class: 'archive-page' }),
    paging = h('div', { class: 'archive-paging' }),
    clear = button('Clear All', { kind: 'danger', icon: 'trash', onClick: () => clearAll() });
  /** Paging of the open tab: what the arrow keys do too. */
  let turn: { back?: () => void; on?: () => void } = {};

  const put = (el: HTMLElement, look: 'parchment' | 'plain' = 'plain') => {
    sheet.classList.toggle('parchment', look === 'parchment');
    sheet.classList.toggle('plain', look === 'plain');
    fill(sheet, el);
  };
  const setPaging = (at: number, last: number | null, go: (page: number) => void) => {
    const more = last === null || at < last;
    turn = { back: at > 0 ? () => go(at - 1) : undefined, on: more ? () => go(at + 1) : undefined };
    fill(
      paging,
      (at > 0 || more) && [
        button('', { icon: 'left', title: 'Previous page', disabled: at === 0, onClick: () => turn.back?.() }),
        h('b', {}, last === null || last === Infinity ? `Page ${at + 1}` : `Page ${at + 1} / ${last + 1}`),
        button('', { icon: 'right', title: 'Next page', disabled: !more, onClick: () => turn.on?.() }),
      ],
    );
  };
  const watch = (recording: unknown) => {
    if (isRecording(recording))
      void app.go('replay', { recording, from: 'history', back: { fromLobby, tab } }, { wipe: true });
    else toast('There is no replay of this match', 'warning');
  };

  const showLocal = () => {
    const all = loadHistory(),
      last = Math.max(0, Math.ceil(all.length / ROWS) - 1);
    pages.local = Math.min(pages.local, last);
    clear.hidden = !all.length;
    if (!all.length) {
      put(
        emptyState(
          'scroll',
          'No local matches found. Play a game first!',
          button('New Game', { kind: 'primary', icon: 'swords', onClick: () => void app.go('setup', {}) }),
        ),
      );
      return;
    }
    put(
      localLedger(all.slice(pages.local * ROWS, (pages.local + 1) * ROWS), (e) => ({
        replay: () => watch(e.recording),
        remove: () => {
          deleteMatch(e.id);
          show();
        },
      })),
      'parchment',
    );
    setPaging(pages.local, last, (p) => {
      pages.local = p;
      show();
    });
  };
  const clearAll = async () => {
    if (
      await confirm({
        title: 'Clear All?',
        text: 'All matches played on this computer will be forgotten, with their replays.',
        yes: 'Clear All',
        danger: true,
        icon: 'trash',
      })
    ) {
      clearHistory();
      show();
    }
  };

  /** Asks the server, with a way forward if it does not answer or nobody is signed in. */
  const ask = async <T>(o: {
    wait: string;
    fail: string;
    sign: string;
    load: (lobby: NonNullable<typeof app.session.lobby>) => Promise<T>;
    done: (answer: T) => void;
  }) => {
    const { lobby } = app.session,
      mine = ++request;
    if (!lobby) {
      put(
        emptyState(
          'user',
          o.sign,
          button('Sign In / Register', { kind: 'primary', icon: 'lock', onClick: () => void app.go('login', {}) }),
        ),
      );
      return;
    }
    put(spinner(o.wait));
    try {
      const answer = await o.load(lobby);
      if (mine === request) o.done(answer);
    } catch (err) {
      if (mine === request && !sentToLogin(app, err))
        put(emptyState('offline', o.fail, button('Retry', { icon: 'refresh', onClick: () => show() })));
    }
  };

  const showOnline = () =>
    ask({
      wait: 'Loading online match history...',
      fail: 'Failed to load online matches. Server may be unavailable.',
      sign: 'Sign in with an account or guest to view online match history.',
      load: (lobby) => lobby.getMatchHistory(ROWS + 1, pages.online * ROWS), // one more than fits tells whether there is another page
      done: (found) => {
        if (!found.length && pages.online > 0) {
          pages.online--;
          show();
          return;
        }
        if (!found.length) {
          put(
            emptyState(
              'globe',
              'No online matches recorded yet.',
              button('To the Lobby', { kind: 'primary', icon: 'globe', onClick: () => void app.go('lobby', {}) }),
            ),
          );
          return;
        }
        put(
          onlineLedger(found.slice(0, ROWS), (e) => ({
            replay: async () => {
              try {
                watch((await app.session.lobby?.getMatchDetails(e.id))?.recording);
              } catch (err) {
                if (!sentToLogin(app, err)) toast('Replay not available', 'error');
              }
            },
            remove: async () => {
              try {
                await app.session.lobby?.deleteMatch(e.id);
                show();
              } catch (err) {
                if (!sentToLogin(app, err)) toast('Failed to delete match', 'error');
              }
            },
          })),
          'parchment',
        );
        setPaging(pages.online, found.length > ROWS ? Infinity : pages.online, (p) => {
          pages.online = p;
          show();
        });
      },
    });
  const showStatistics = () =>
    ask({
      wait: 'Loading stats...',
      fail: 'Could not retrieve stats',
      sign: 'Not signed in. Your record is kept for online matches.',
      load: (l) => l.getUserStats(),
      done: (s) => put(recordSheet(app.session.auth.getUser()?.name ?? 'You', s)),
    });
  const showRanking = () =>
    ask({
      wait: 'Loading leaderboard...',
      fail: 'Could not load the leaderboard',
      sign: 'Sign in to see who rules this server.',
      load: (l) => l.getLeaderboard(PLACES),
      done: (all) => {
        put(
          all.length
            ? ranking(all, app.session.auth.getUser()?.id)
            : emptyState('crown', 'Nobody has won an online match yet. The first place is free.'),
        );
        sheet.querySelector('.mine')?.scrollIntoView?.({ block: 'nearest' });
      },
    });

  const show = () => {
    request++;
    turn = {};
    fill(paging);
    clear.hidden = true;
    if (tab === 'local') showLocal();
    else if (tab === 'online') void showOnline();
    else if (tab === 'statistics') void showStatistics();
    else if (tab === 'leaderboard') void showRanking();
    else put(honours());
  };
  const back = () => void app.go(fromLobby ? 'lobby' : 'menu', {});
  const bar = tabs<Tab>({
    tabs: TABS,
    value: tab,
    onChange: (t) => {
      tab = t;
      show();
    },
  });

  return {
    el: page(
      {
        title: 'Match History',
        class: 'archive',
        right: nameplate(app),
        foot: [
          button('Back', { icon: 'back', cue: 'ui.back', onClick: back }),
          h('div', { class: 'grow' }),
          paging,
          h('div', { class: 'grow' }),
          clear,
        ],
      },
      bar.el,
      sheet,
    ),
    enter: () => {
      app.world.backdrop('lobby');
      app.audio.setScene('lobby');
      show();
    },
    leave: () => {
      request++;
    },
    key: (e) => {
      if (e.defaultPrevented) return false;
      if (e.key === 'Escape') {
        cue('ui.back');
        back();
        return true;
      }
      const go =
        e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? turn.on
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
            ? turn.back
            : undefined;
      if (go) {
        cue('ui.click');
        go();
      }
      return !!go;
    },
  };
};
