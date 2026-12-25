import { beforeEach, describe, expect, it } from 'vitest';
import type { App } from '../../src/app/app';
import { closeAllDialogs, isDialogOpen } from '../../src/ui/kit';
import { menuScreen } from '../../src/ui/screens/menu';
import { buttonOf, fakeApp, flush, show } from './fakes';

const press = (el: Element, key: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const open = async (o?: Parameters<typeof fakeApp>[0]) => {
  const f = fakeApp(o);
  return { ...f, screen: await show(menuScreen(f.app as App, {})) };
};
beforeEach(() => {
  closeAllDialogs();
  localStorage.clear();
  document.documentElement.className = 'calm';
});

describe('title menu', () => {
  it('leads everywhere', async () => {
    const { screen, go, world, audio } = await open();
    expect(world.backdrop).toHaveBeenCalledWith('title');
    expect(audio.setScene).toHaveBeenCalledWith('title');
    for (const [label, route] of [
      ['New Game', 'setup'],
      ['Play Online', 'login'],
      ['History', 'history'],
    ] as const) {
      buttonOf(screen.el, label).click();
      expect(go).toHaveBeenLastCalledWith(route, {});
    }
    for (const [label, title] of [
      ['How to Play', 'How to Play'],
      ['Settings', 'Settings'],
      ['Honours', 'Achievements'],
    ] as const) {
      buttonOf(screen.el, label).click();
      expect(document.querySelector('.dw-dialog')?.getAttribute('aria-label')).toBe(title);
      closeAllDialogs();
    }
    void screen.leave?.();
  });

  it('starts a quick battle with a seed', async () => {
    const { screen, go } = await open();
    screen.el.querySelectorAll<HTMLButtonElement>('.menu-row button')[1].click();
    const [route, data] = go.mock.calls.at(-1) as unknown as [string, { config: { mapSeed: string } }];
    expect(route).toBe('game');
    expect(Number(data.config.mapSeed)).toBeGreaterThan(0);
    void screen.leave?.();
  });

  it('works with the arrow keys from the start', async () => {
    const { screen } = await open();
    (document.activeElement as HTMLElement | null)?.blur?.();
    expect(screen.key?.(new KeyboardEvent('keydown', { key: 'ArrowDown' }))).toBe(true);
    expect(document.activeElement).toBe(buttonOf(screen.el, 'New Game'));
    press(document.activeElement!, 'ArrowDown');
    press(document.activeElement!, 'ArrowDown');
    expect(document.activeElement).toBe(buttonOf(screen.el, 'Play Online'));
    void screen.leave?.();
  });

  it('shows who is signed in, their record, and logs out', async () => {
    const { screen, logout, lobby } = await open({ user: { id: '1', name: 'Ada', isGuest: false } }),
      badge = screen.el.querySelector<HTMLElement>('.menu-badge')!;
    expect(badge.textContent).toContain('Ada');
    badge.querySelector('button')!.click();
    await flush();
    expect(lobby.getUserStats).toHaveBeenCalled();
    expect(document.querySelector('.menu-stats')!.textContent).toContain('40%');
    buttonOf(document.body, 'Log out').click();
    await flush();
    expect(logout).toHaveBeenCalled();
    expect(isDialogOpen()).toBe(false);
    expect(badge.textContent).toContain('Sign in');
    void screen.leave?.();
  });

  it('says so when the server is silent, and tries again', async () => {
    const { screen, lobby } = await open();
    lobby.getUserStats.mockRejectedValueOnce(new TypeError('fetch failed'));
    screen.el.querySelector<HTMLButtonElement>('.menu-badge button')!.click();
    await flush();
    expect(document.querySelector('.menu-stats')!.textContent).toContain('does not answer');
    buttonOf(document.body, 'Try again').click();
    await flush();
    expect(document.querySelector('.menu-stats')!.textContent).toContain('Victories');
    void screen.leave?.();
  });

  it('invites a stranger to sign in', async () => {
    const { screen, go } = await open({ loggedIn: false });
    buttonOf(screen.el, 'Sign in').click();
    buttonOf(document.querySelector('.dw-dialog footer')!, 'Sign in').click();
    expect(go).toHaveBeenLastCalledWith('login', {});
    void screen.leave?.();
  });
});
