import { describe, expect, it } from 'vitest';
import { cleanName, loginProblem, loginScreen } from '../../src/ui/screens/login';
import { buttonOf, fakeApp, flush, show } from './fakes';

const type = (el: HTMLInputElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new Event('input'));
};
const enter = (el: HTMLElement) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

describe('login: what may be entered', () => {
  it('asks for names and passwords that are long enough', () => {
    expect(loginProblem('guest', ' a ', '', '')).toMatch(/at least 2/);
    expect(loginProblem('guest', 'Al', '', '')).toBeNull();
    expect(loginProblem('login', 'al', 'password1', '')).toMatch(/at least 3/);
    expect(loginProblem('login', 'ada', 'short', '')).toMatch(/at least 8/);
    expect(loginProblem('login', 'ada', 'password1', '')).toBeNull();
    expect(loginProblem('register', 'ada', 'password1', 'password2')).toMatch(/do not match/);
    expect(loginProblem('register', 'ada', 'password1', 'password1')).toBeNull();
  });
  it('keeps out characters the server refuses', () => {
    expect(cleanName('guest', 'Ada <b> L-1')).toBe('Ada b L-1');
    expect(cleanName('login', 'Ada L-1')).toBe('AdaL1');
    expect(cleanName('guest', 'x'.repeat(40))).toHaveLength(20);
  });
});

describe('login screen', () => {
  it('logs a guest in and goes on to the lobby', async () => {
    const f = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(f.app, {}));
    const name = s.el.querySelector('input')!;
    type(name, ' Ada ');
    enter(name);
    await flush();
    expect(f.auth.loginAsGuest).toHaveBeenCalledWith('Ada');
    expect(f.go).toHaveBeenCalledWith('lobby', {});
  });

  it('says what is wrong and does not ask the server', async () => {
    const f = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(f.app, {}));
    buttonOf(s.el, 'Play as Guest').click();
    await flush();
    expect(s.el.querySelector('.ol-status')!.textContent).toMatch(/at least 2/);
    expect(f.auth.loginAsGuest).not.toHaveBeenCalled();
  });

  it('registers with a repeated password; Enter walks through the fields', async () => {
    const f = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(f.app, {}));
    buttonOf(s.el, 'Register').click();
    const [name, password, again] = [...s.el.querySelectorAll('input')];
    type(name, 'ada_l');
    enter(name);
    expect(document.activeElement).toBe(password);
    type(password, 'password1');
    enter(password);
    expect(document.activeElement).toBe(again);
    type(again, 'password1');
    enter(again);
    await flush();
    expect(f.auth.register).toHaveBeenCalledWith('ada_l', 'password1');
    expect(f.go).toHaveBeenCalledWith('lobby', {});
  });

  it('shows what the server answered and can be tried again', async () => {
    const f = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(f.app, {}));
    f.auth.login.mockRejectedValueOnce(new Error('Invalid credentials'));
    buttonOf(s.el, 'Sign In').click();
    const [name, password] = [...s.el.querySelectorAll('input')];
    type(name, 'ada');
    type(password, 'password1');
    const send = s.el.querySelector<HTMLButtonElement>('.login-send')!;
    send.click();
    expect(send.disabled).toBe(true);
    await flush();
    expect(s.el.querySelector('.ol-status')!.textContent).toBe('Invalid credentials');
    expect(send.disabled).toBe(false);
    expect(f.go).not.toHaveBeenCalled();
    send.click();
    await flush();
    expect(f.go).toHaveBeenCalledWith('lobby', {});
  });

  it('says in plain words that the server is gone', async () => {
    const f = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(f.app, {}));
    for (const words of [
      new TypeError('Failed to fetch'),
      new TypeError('Load failed'),
      new Error('websocket error'),
    ]) {
      f.auth.loginAsGuest.mockRejectedValueOnce(words);
      type(s.el.querySelector('input')!, 'Ada');
      buttonOf(s.el, 'Play as Guest').click();
      await flush();
      expect(s.el.querySelector('.ol-status')!.textContent).toBe('The server does not answer.');
    }
  });

  it('goes straight on when somebody is logged in, and tells why somebody was sent here', async () => {
    const f = fakeApp();
    await show(loginScreen(f.app, {}));
    expect(f.go).toHaveBeenCalledWith('lobby', {});
    const g = fakeApp({ loggedIn: false }),
      s = await show(loginScreen(g.app, { message: 'Session expired' }));
    expect(s.el.querySelector('.ol-status')!.textContent).toBe('Session expired');
    expect(s.key!(new KeyboardEvent('keydown', { key: 'Escape' }))).toBe(true);
    expect(g.go).toHaveBeenCalledWith('menu', {});
  });
});
