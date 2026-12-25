/** Every building block of the interface in every state, only in development: http://localhost:<port>/?dev=kit  (part=all|icons|dialog|toast) */
import {
  button,
  choice,
  crest,
  dialog,
  dieFace,
  emptyState,
  h,
  icon,
  ICONS,
  keycap,
  naturalIcon,
  panel,
  rich,
  select,
  slider,
  spinner,
  stat,
  tabs,
  textField,
  toast,
  toggle,
} from '../ui/kit';

const row = (...c: (Node | string)[]) =>
  h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 'calc(var(--px)*6)', alignItems: 'center' } }, c);
const col = (...c: (Node | string)[]) =>
  h('div', { style: { display: 'grid', gap: 'calc(var(--px)*8)', alignContent: 'start' } }, c);
const no = () => {};

export function openGallery(ui: HTMLElement, q: URLSearchParams): void {
  const measure = () => {
    const d = devicePixelRatio || 1;
    ui.style.setProperty('--px', `${Math.max(2, Math.round((innerHeight * d) / 440)) / d}px`);
  };
  measure();
  addEventListener('resize', measure);
  const part = q.get('part') ?? 'all';
  ui.style.background = 'linear-gradient(#24524a, #14426c)';
  ui.style.overflow = 'auto';
  const page = h('div', {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(calc(var(--px)*290), 1fr))',
      gap: 'calc(var(--px)*8)',
      padding: 'calc(var(--px)*8)',
      alignItems: 'start',
    },
  });
  if (part === 'icons') {
    page.style.display = 'flex';
    page.style.flexWrap = 'wrap';
    page.append(
      ...ICONS.map((n) =>
        h(
          'div',
          {
            style: {
              width: 'calc(var(--px)*58)',
              display: 'grid',
              justifyItems: 'center',
              gap: 'calc(var(--px)*2)',
              background: '#17162f',
              padding: 'calc(var(--px)*4)',
            },
          },
          row(naturalIcon(n, 2), icon(n)),
          h('span', { style: { fontSize: 'calc(var(--px)*8)' } }, n),
        ),
      ),
    );
    ui.append(page);
    return;
  }
  const kinds = ['plain', 'primary', 'danger', 'ghost', 'plank'] as const;
  page.append(
    panel(
      { title: 'Buttons of Iron', kind: 'wood' },
      col(
        ...kinds.map((kind) =>
          row(
            button('Attack', { kind, onClick: no }),
            button('Attack', { kind, icon: 'sword', onClick: no }),
            button('Off', { kind, disabled: true, onClick: no }),
            button('Held', { kind, class: 'held', onClick: no }),
          ),
        ),
        row(
          button('Begin the War', { kind: 'primary', size: 'large', icon: 'swords', onClick: no }),
          button('Small', { size: 'small', icon: 'undo', hotkey: 'Z', onClick: no }),
        ),
        row(
          button('', { icon: 'settings', title: 'Settings', onClick: no }),
          button('', { icon: 'mute', title: 'Sound', kind: 'ghost', onClick: no }),
          button('End Turn', { icon: 'end-turn', hotkey: 'E', onClick: no }),
        ),
      ),
    ),
    panel(
      { title: 'Choices', kind: 'wood' },
      col(
        tabs({
          tabs: [
            { value: 'a', label: 'Land', icon: 'map' },
            { value: 'b', label: 'Rivals', icon: 'robot' },
            { value: 'c', label: 'Rules', icon: 'scroll' },
          ],
          value: 'a',
          onChange: no,
        }).el,
        choice({
          label: 'Map size',
          options: ['S', 'M', 'L', 'XL', 'XXL'].map((v) => ({ value: v, label: v })),
          value: 'L',
          onChange: no,
        }).el,
        toggle({ label: 'Fog of War', icon: 'fog', value: true, onChange: no }).el,
        toggle({ label: 'Power-ups', icon: 'charge', value: false, onChange: no }).el,
        slider({ label: 'Music', icon: 'music', min: 0, max: 100, value: 60, format: (v) => `${v} %`, onChange: no })
          .el,
        select({
          label: 'Character',
          options: ['Random', 'Cautious', 'Reckless'].map((v) => ({ value: v, label: v })),
          value: 'Cautious',
          onChange: no,
        }).el,
        textField({ label: 'Name', value: 'Ragnhild', onInput: no }).el,
        (() => {
          const f = textField({ label: 'Password', placeholder: 'at least 8 characters', type: 'password' });
          f.setError('That is not the password.');
          return f.el;
        })(),
      ),
    ),
    panel(
      { title: 'Parchment', kind: 'parchment' },
      h(
        'p',
        {},
        'Once the dice were giants. They sleep on the hills now, and whoever wakes them owns the land. 0123456789 → ∞ ≥ – … × %',
      ),
      row(stat('Victories', 12, 'crown'), stat('Win rate', '48%')),
      row(keycap('E'), keycap('Space'), 'ends the turn'),
      toggle({ label: 'Alliances', icon: 'alliance', value: true, onChange: no }).el,
      h('p', {}, rich('⚔️ Ragnhild attacked T4 → T7 (won 21 vs 14) 🦄 and 👑 rules 🌍')),
    ),
    panel(
      { title: 'Plain Panel' },
      col(
        row(...[0, 1, 2, 3, 4, 5, 6, 7, -1].map((p) => crest(p))),
        row(...[0, 1, 2, 3, 4, 5, 6, 7].map((p) => crest(p, { scale: 2 }))),
        row(...[1, 2, 3, 4, 5, 6].map((v) => dieFace(v, v - 1))),
        row(...[1, 2, 3, 4, 5, 6].map((v) => dieFace(v, 6 - v, { scale: 2 }))),
        row(spinner('Calling the banners')),
        h('p', {}, rich('🤝 Red and Green formed an alliance (5 turns)')),
        h('p', {}, rich('⚡ charge spawned on T7 (Blue)')),
      ),
    ),
    panel(
      { title: 'Nothing Here' },
      emptyState('scroll', 'No battles have been written down yet.', button('Play', { kind: 'primary', onClick: no })),
    ),
  );
  ui.append(page);
  if (part === 'dialog')
    dialog({
      title: 'Leave the Battle?',
      icon: 'flag',
      body: h('p', {}, 'Your land will be lost, and the bards will sing about it for years.'),
      actions: [{ label: 'Stay' }, { label: 'Leave', kind: 'danger', icon: 'surrender' }],
    });
  if (part === 'toast')
    for (const k of ['info', 'success', 'warning', 'error'] as const)
      toast(
        {
          info: 'Ragnhild has joined',
          success: 'Alliance formed with AI Red',
          warning: 'The connection is weak',
          error: 'The server does not answer. Is it running, and can this computer reach it?',
        }[k],
        k,
        { seconds: 60 },
      );
}
