import { getAchievementStatus } from '@dicewars/shared';
import type { App } from '../../../app/app';
import { AuthExpiredError } from '../../../network/LobbyClient';
import { button, confirm, crest, dialog, emptyState, fill, h, icon, rich, spinner, stat, type Dialog } from '../../kit';

/** Who is logged in, and how the wars went so far. `changed` is called after logging out. */
export function openProfile(app: App, changed: () => void): Dialog {
  const user = app.session.auth.getUser(),
    lobby = app.session.lobby;
  if (!user || !lobby)
    return dialog({
      title: 'Your Profile',
      icon: 'user',
      body: h(
        'p',
        { class: 'menu-note' },
        'You are not signed in. With a name of your own you can play against others, and the server writes down your battles.',
      ),
      actions: [
        { label: 'Not now' },
        { label: 'Sign in', kind: 'primary', icon: 'user', onClick: () => app.go('login', {}) },
      ],
    });
  const numbers = h('div', { class: 'menu-stats' }, spinner('Asking the chronicler'));
  const load = async () => {
    fill(numbers, spinner('Asking the chronicler'));
    try {
      const s = await lobby.getUserStats();
      fill(
        numbers,
        stat('Games', s.totalGames, 'die'),
        stat('Victories', s.wins, 'crown'),
        stat('Defeats', s.losses, 'skull'),
        stat('Win rate', `${s.winRate}%`, 'trophy'),
        stat('Turns a game', s.averageTurnCount, 'hourglass'),
        stat('Best streak', s.longestWinStreak, 'fire'),
      );
    } catch (err) {
      const expired = err instanceof AuthExpiredError;
      if (expired) {
        app.session.logout();
        changed();
      }
      fill(
        numbers,
        emptyState(
          expired ? 'lock' : 'offline',
          expired ? 'Your visit has run out. Please sign in again.' : 'The server does not answer.',
          expired
            ? button('Sign in', {
                kind: 'primary',
                onClick: () => {
                  d.close();
                  void app.go('login', {});
                },
              })
            : button('Try again', { icon: 'refresh', onClick: () => void load() }),
        ),
      );
    }
  };
  const d = dialog({
    title: 'Your Profile',
    class: 'menu-profile',
    body: [
      h(
        'div',
        { class: 'menu-who' },
        crest(0, { scale: 2 }),
        h('div', {}, h('b', {}, user.name), h('span', {}, user.isGuest ? 'Guest' : 'Member')),
      ),
      numbers,
    ],
    actions: [
      {
        label: 'Log out',
        icon: 'back',
        keep: true,
        onClick: async () => {
          if (
            user.isGuest &&
            !(await confirm({
              title: 'Log out?',
              icon: 'warning',
              text: 'A guest cannot come back: this name and its record stay behind.',
              yes: 'Log out',
              danger: true,
            }))
          )
            return;
          app.session.logout();
          d.close();
          changed();
        },
      },
      { label: 'Close', kind: 'primary' },
    ],
  });
  void load();
  return d;
}

export function openAchievements(): Dialog {
  const all = getAchievementStatus(),
    done = all.filter((a) => a.unlocked).length;
  const date = (iso: string | null) => {
    const d = iso ? new Date(iso) : null;
    return d && !Number.isNaN(d.getTime())
      ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : null;
  };
  return dialog({
    title: 'Achievements',
    icon: 'trophy',
    wide: true,
    class: 'menu-honours',
    actions: [{ label: 'Close', kind: 'primary' }],
    body: [
      h(
        'div',
        { class: 'menu-progress', style: { '--done': String(done / all.length) } },
        h('span', {}, `${done} of ${all.length} earned`),
      ),
      h(
        'ul',
        { class: 'menu-medals' },
        [...all]
          .sort((a, b) => Number(b.unlocked) - Number(a.unlocked))
          .map((a) =>
            h(
              'li',
              { class: a.unlocked ? 'won' : '' },
              h('i', {}, a.unlocked ? rich(a.def.emoji) : icon('lock')),
              h(
                'div',
                {},
                h('b', {}, a.def.name),
                h('span', {}, a.def.description),
                a.unlocked && date(a.unlockedAt) && h('small', {}, date(a.unlockedAt)),
              ),
            ),
          ),
      ),
    ],
  });
}
