import './page.css';
import { h, icon, type Child } from '../../kit';
import type { App } from '../../../app/app';

/** Title, middle, ways out. Whatever stands in the middle may let the world shine through. */
export function page(
  o: { title: string; sub?: Child; right?: Child; foot: Child; class?: string },
  ...main: Child[]
): HTMLElement {
  return h(
    'div',
    { class: 'dw-screen' },
    h(
      'div',
      { class: `ol-page ${o.class ?? ''}` },
      h(
        'header',
        { class: 'ol-head' },
        h('h1', { class: 'ol-title' }, o.title),
        h('div', { class: 'ol-sub grow' }, o.sub),
        o.right,
      ),
      h('main', { class: 'ol-main' }, main),
      h('footer', { class: 'ol-foot' }, o.foot),
    ),
  );
}

/** One line that says what is going on. */
export function statusLine(): { el: HTMLElement; say(text: string, kind?: 'bad' | 'good' | ''): void } {
  const el = h('p', { class: 'ol-status', role: 'status' });
  return {
    el,
    say: (text, kind = '') => {
      el.className = `ol-status ${kind}`;
      el.replaceChildren(
        ...(text ? [icon(kind === 'bad' ? 'warning' : kind === 'good' ? 'check' : 'info'), text] : []),
      );
    },
  };
}

/** Who is logged in. */
export function nameplate(app: App): HTMLElement | null {
  const user = app.session.auth.getUser();
  if (!user) return null;
  return h(
    'div',
    { class: 'ol-who', title: user.name },
    icon('user'),
    h('b', {}, user.name),
    h('small', {}, user.isGuest ? 'Guest' : 'Member'),
  );
}
