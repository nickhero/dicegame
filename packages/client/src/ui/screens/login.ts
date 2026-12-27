import './login/login.css';
import type { ScreenFactory } from '../../app/screen';
import { button, cue, fill, h, panel, tabs, textField } from '../kit';
import { statusLine } from './lobby/page';
import { messageOf } from './login/expired';

type Mode = 'guest' | 'login' | 'register';
const MODES: Record<Mode, { name: string; hint: string; send: string }> = {
  guest: { name: 'Display Name', hint: 'Pick a name and play. No account needed.', send: 'Play as Guest' },
  login: { name: 'Username', hint: 'Welcome back, commander.', send: 'Sign In' },
  register: {
    name: 'Username',
    hint: 'An account keeps your matches and your place on the leaderboard.',
    send: 'Create Account',
  },
};
const NAME_LENGTH = 20,
  PASSWORD_LENGTH = 50;

/** What is wrong with the entries, or null. The server checks again. */
export function loginProblem(mode: Mode, name: string, password: string, repeated: string): string | null {
  const n = name.trim();
  if (mode === 'guest') return n.length < 2 ? 'Please enter at least 2 characters' : null;
  if (n.length < 3) return 'Username must be at least 3 characters';
  if (password.length < 8) return 'Password must be at least 8 characters';
  return mode === 'register' && password !== repeated ? 'Passwords do not match' : null;
}
/** Only the characters the server accepts in a name. */
export const cleanName = (mode: Mode, text: string): string =>
  text.replace(mode === 'guest' ? /[^a-zA-Z0-9 _-]/g : /[^a-zA-Z0-9_]/g, '').slice(0, NAME_LENGTH);

export const loginScreen: ScreenFactory<'login'> = (app, { message }) => {
  const { auth } = app.session;
  let mode: Mode = 'guest',
    busy = false,
    left = false;
  const status = statusLine(),
    hint = h('p', { class: 'login-hint' }),
    form = h('div', { class: 'login-form' });
  const entries = { name: '', password: '', repeated: '' };

  let send = button('', { onClick: () => {} });

  const build = () => {
    const m = MODES[mode];
    entries.name = cleanName(mode, entries.name);
    hint.textContent = m.hint;
    send = button(m.send, {
      kind: 'primary',
      size: 'large',
      class: 'login-send',
      disabled: busy,
      onClick: () => submit(),
    });
    const name = textField({
      label: m.name,
      value: entries.name,
      maxLength: NAME_LENGTH,
      autocomplete: mode === 'guest' ? 'nickname' : 'username',
      onEnter: () => next(name.input),
      onInput: (v) => {
        const c = cleanName(mode, v);
        if (c !== v) name.set(c);
        entries.name = c;
      },
    });
    const password = textField({
      label: mode === 'register' ? 'Password (min 8 characters)' : 'Password',
      type: 'password',
      maxLength: PASSWORD_LENGTH,
      value: entries.password,
      autocomplete: mode === 'register' ? 'new-password' : 'current-password',
      onInput: (v) => {
        entries.password = v;
      },
      onEnter: () => next(password.input),
    });
    const repeated = textField({
      label: 'Confirm Password',
      type: 'password',
      maxLength: PASSWORD_LENGTH,
      value: entries.repeated,
      autocomplete: 'new-password',
      onInput: (v) => {
        entries.repeated = v;
      },
      onEnter: () => next(repeated.input),
    });
    gate.classList.toggle('register', mode === 'register');
    fill(form, name.el, mode !== 'guest' && password.el, mode === 'register' && repeated.el, send);
    form.querySelector('input')?.focus();
  };
  /** Enter goes to the next field, and from the last one through the gate. */
  const next = (from: HTMLInputElement) => {
    const all = [...form.querySelectorAll('input')],
      after = all[all.indexOf(from) + 1];
    if (after) after.focus();
    else void submit();
  };

  const refuse = (text: string) => {
    status.say(text, 'bad');
    cue('ui.error');
    gate.classList.remove('shut');
    void gate.offsetWidth;
    gate.classList.add('shut');
  };
  const submit = async () => {
    if (busy) return;
    const problem = loginProblem(mode, entries.name, entries.password, entries.repeated);
    if (problem) {
      refuse(problem);
      return;
    }
    const name = entries.name.trim();
    busy = true;
    send.disabled = true;
    status.say('Processing...');
    try {
      if (mode === 'guest') await auth.loginAsGuest(name);
      else if (mode === 'login') await auth.login(name, entries.password);
      else await auth.register(name, entries.password);
      if (left) return;
      status.say('Success! Loading lobby...', 'good');
      void app.go('lobby', {});
    } catch (err) {
      busy = false;
      send.disabled = false;
      if (!left) refuse(messageOf(err, 'Authentication failed'));
    }
  };

  const back = () => void app.go('menu', {});
  const modes = tabs<Mode>({
    tabs: [
      { value: 'guest', label: 'Guest Play', icon: 'user' },
      { value: 'login', label: 'Sign In', icon: 'lock' },
      { value: 'register', label: 'Register', icon: 'plus' },
    ],
    value: mode,
    onChange: (v) => {
      mode = v;
      status.say('');
      build();
    },
  });
  const gate = panel(
    { kind: 'large', class: 'login-gate' },
    modes.el,
    hint,
    form,
    h('div', { class: 'login-foot' }, button('Back', { icon: 'back', cue: 'ui.back', onClick: back }), status.el),
  );
  const el = h(
    'div',
    { class: 'dw-screen' },
    h(
      'div',
      { class: 'login' },
      h('h1', { class: 'login-title' }, 'DiceWars Online'),
      h('p', { class: 'login-sub' }, 'Multiplayer territory strategy'),
      gate,
    ),
  );

  return {
    el,
    enter: () => {
      if (auth.isAuthenticated()) {
        void app.go('lobby', {});
        return;
      }
      app.world.backdrop('lobby');
      app.audio.setScene('lobby');
      build();
      if (message) status.say(message, 'bad');
    },
    leave: () => {
      left = true;
    },
    key: (e) => {
      if (e.key !== 'Escape') return false;
      cue('ui.back');
      back();
      return true;
    },
  };
};
