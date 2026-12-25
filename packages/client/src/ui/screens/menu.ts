import './menu/menu.css';
import { getAchievementStatus, loadHistory } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { VERSION } from '../../version';
import { openHelp } from '../help';
import { arrowKeys, button, crest, cue, fill, h, icon, watchSize, type ButtonOptions } from '../kit';
import { openSettings } from '../settings';
import { openAchievements, openProfile } from './menu/account';
import { Logo } from './menu/logo';
import { quickMatch } from './setup/config';

/** The title: the forged name of the game and the ways into it, on boards that hang from chains. */
export const menuScreen: ScreenFactory<'menu'> = (app) => {
  const logo = new Logo(() => app.settings.get().calm),
    honours = getAchievementStatus(),
    battles = loadHistory().length;
  const way = (label: string, o: ButtonOptions) => button(label, { kind: 'plank', ...o });
  const count = (b: HTMLElement, n: string | number) => {
    if (n) b.append(h('small', {}, n));
    return b;
  };
  const row = (i: number, ...ways: HTMLElement[]) => h('div', { class: 'menu-row', style: { '--i': String(i) } }, ways);
  const nav = h(
    'nav',
    { class: 'menu-ways', 'aria-label': 'Main menu' },
    row(
      0,
      button('New Game', {
        kind: 'primary',
        size: 'large',
        icon: 'swords',
        class: 'wide',
        onClick: () => void app.go('setup', {}),
      }),
      button('', {
        kind: 'primary',
        size: 'large',
        icon: 'charge',
        title: 'Quick battle with the rules of your last match',
        cue: 'game.start',
        onClick: () => void app.go('game', { config: quickMatch() }, { wipe: true }),
      }),
    ),
    row(
      1,
      way('Play Online', { size: 'large', icon: 'globe', class: 'wide', onClick: () => void app.go('login', {}) }),
    ),
    row(
      2,
      count(
        way('History', { icon: 'scroll', class: 'wide', onClick: () => void app.go('history', {}) }),
        battles || '',
      ),
      count(
        way('Honours', {
          icon: 'trophy',
          class: 'wide',
          title: 'Achievements',
          onClick: () => void openAchievements(),
        }),
        `${honours.filter((a) => a.unlocked).length}/${honours.length}`,
      ),
    ),
    row(
      3,
      way('How to Play', { icon: 'help', class: 'wide', onClick: () => void openHelp() }),
      way('Settings', { icon: 'settings', class: 'wide', onClick: () => void openSettings(app) }),
    ),
  );
  arrowKeys(nav, 'both');
  const badge = h('div', { class: 'menu-badge' });
  const showUser = () => {
    const user = app.session.auth.getUser(),
      b = button(user ? user.name : 'Sign in', {
        title: user ? 'Your profile and statistics' : 'Sign in to keep your record',
        onClick: () => void openProfile(app, showUser),
      });
    if (user) {
      b.prepend(crest(0));
      b.append(h('small', {}, user.isGuest ? 'Guest' : 'Member'));
    } else b.prepend(icon('user'));
    fill(badge, b);
  };
  showUser();
  const el = h(
    'div',
    { class: 'dw-screen menu' },
    h(
      'div',
      { class: 'menu-column' },
      logo.el,
      h('p', { class: 'menu-motto' }, h('span', {}, 'Roll for the realm')),
      nav,
    ),
    badge,
    h('p', { class: 'menu-version' }, `Version ${VERSION}`),
  );
  let unwatch = () => {};
  return {
    el,
    enter: () => {
      app.world.close();
      app.world.backdrop('title');
      app.audio.setScene('title');
      unwatch = watchSize(el, (w, hgt) => {
        const roomy = w >= 860 && hgt >= 460;
        el.classList.toggle('roomy', roomy);
        el.classList.toggle('tight', hgt < 340);
        void logo.resize(roomy ? 3 : 2);
      });
      logo.start();
    },
    leave: () => {
      unwatch();
      logo.stop();
      if (app.settings.get().calm) return;
      el.classList.add('leaving');
      return new Promise((done) => setTimeout(done, 190));
    },
    key: (e) => {
      if (
        nav.contains(document.activeElement) ||
        !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key) ||
        (e.key === 'Enter' && document.activeElement !== document.body)
      )
        return false;
      nav.querySelector('button')!.focus();
      cue('ui.hover');
      return true;
    },
  };
};
