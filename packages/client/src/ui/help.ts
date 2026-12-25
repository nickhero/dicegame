import './help.css';
import { POWER_UPS, type PowerUpType } from '@dicewars/shared';
import { playerCss, rampCss } from '../world/core/ramps';
import {
  dialog,
  dieFace,
  fill,
  h,
  icon,
  keycap,
  naturalIcon,
  tabs,
  type Child,
  type Dialog,
  type IconName,
} from './kit';
import { cssUrl, picture } from './kit/paint';

export interface HelpOptions {
  /** Which keys work: taking back is possible, the match is online, this computer only watches. */
  undo?: boolean;
  online?: boolean;
  spectator?: boolean;
  page?: 'rules' | 'powers' | 'keys';
}

const rule = (title: string, text: string, ...art: Child[]) =>
  h(
    'div',
    { class: 'help-rule' },
    h('div', { class: 'help-art', 'aria-hidden': 'true' }, art),
    h('p', {}, h('b', {}, title), text),
  );
const dice = (player: number, cols: number, ...values: number[]) =>
  h(
    'span',
    { class: 'help-dice', style: { '--cols': String(cols) } },
    values.map((v) => dieFace(v, player)),
  );

/** A tiny map: digits are players, capital letters the land that hangs together (player 0). */
const LANDS = ['..AAA1112..', '.AAAA11222.', '.AAA111222.', '..1AAA1200.', '..11AA2200.'];
const miniMap = () =>
  picture(78, 38, (b) => {
    const at = (x: number, y: number) => LANDS[y]?.[x] ?? '.',
      of = (c: string) => (c === 'A' ? 0 : Number(c));
    LANDS.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c === '.') return;
        const px = x * 7 + 1,
          py = y * 7 + 1,
          p = of(c),
          lit = c === 'A';
        b.rect(px - 1, py, 9, 9, rampCss('ink', 0));
        b.rect(px, py, 7, 7, playerCss(p, lit ? 5 : 3));
        b.rect(px, py, 7, 1, playerCss(p, lit ? 7 : 4));
        if (at(x, y + 1) === '.') b.rect(px, py + 7, 7, 2, playerCss(p, 1));
      }),
    );
    // edges between different owners, a golden line around the land that counts
    LANDS.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c === '.') return;
        const px = x * 7 + 1,
          py = y * 7 + 1,
          line = c === 'A' ? rampCss('gold', 6) : rampCss('ink', 0);
        if (at(x + 1, y) !== c) b.rect(px + 6, py, 1, 7, line);
        if (at(x, y + 1) !== c) b.rect(px, py + 6, 7, 1, line);
        if (c === 'A' && at(x - 1, y) !== c) b.rect(px, py, 1, 7, line);
        if (c === 'A' && at(x, y - 1) !== c) b.rect(px, py, 7, 1, line);
      }),
    );
  });

const rules = () =>
  h(
    'div',
    { class: 'help-page' },
    rule(
      'Attack a neighbour',
      'Pick one of your lands with at least two dice, then an enemy land beside it.',
      dice(0, 2, 5, 3, 6, 4),
      icon('right', { color: rampCss('gold', 6) }),
      dice(1, 2, 2, 4),
    ),
    rule(
      'All dice are thrown',
      'The higher sum wins. If both are equal, the defender holds the land.',
      dice(0, 2, 6, 5),
      h('b', {}, '11'),
      icon('swords', { color: rampCss('iron', 6) }),
      h('b', {}, '9'),
      dice(1, 2, 4, 5),
    ),
    rule(
      'One die stays behind',
      'A victor moves in with all dice but one. After a defeat only one die is left on the land that attacked.',
      dice(0, 1, 1),
      icon('right', { color: rampCss('gold', 6) }),
      dice(0, 2, 3, 5, 6),
    ),
    rule(
      'Keep your lands together',
      'When you end your turn you get as many dice as your largest connected realm has lands. They fall on your lands by chance, eight fit on each, and what is left over is saved.',
      h('i', { class: 'help-map', style: { backgroundImage: cssUrl(miniMap()) } }),
    ),
    rule('The last ruler wins', 'Whoever has no land left is out. Conquer everything!', naturalIcon('crown', 2)),
  );

const POWERS: readonly { type: PowerUpType; icon: IconName; when: string }[] = [
  { type: 'shield', icon: 'shield', when: 'Works by itself.' },
  { type: 'charge', icon: 'charge', when: 'Works by itself.' },
  { type: 'fortify', icon: 'fortify', when: 'Click your land to use it.' },
  { type: 'reinforce', icon: 'reinforce', when: 'Click your land to use it.' },
];
const power = (name: IconName, title: string, text: string, wide = false) =>
  h('div', { class: `help-power${wide ? ' full' : ''}` }, naturalIcon(name, 2), h('p', {}, h('b', {}, title), text));
const powers = () =>
  h(
    'div',
    { class: 'help-powers' },
    POWERS.map((p) => power(p.icon, POWER_UPS[p.type].label, `${POWER_UPS[p.type].description}. ${p.when}`)),
    power(
      'alliance',
      'Alliances',
      'Two rulers promise not to attack each other for five turns. Whoever breaks the word loses the trust of all others.',
      true,
    ),
    power('fog', 'Fog of War', 'You see only your own lands and those that touch them.', true),
  );

const keys = (o: HelpOptions) => {
  const list: [string[], string][] = [];
  if (o.spectator) list.push([['Space'], 'Pause and go on']);
  else
    list.push(
      [['Click'], 'Choose your land, then the target'],
      [['Right click'], 'Let go of the chosen land'],
      [['Arrows', 'Enter'], 'The same without a mouse'],
      [['E', 'Space'], 'End your turn'],
    );
  if (o.undo !== false && !o.online && !o.spectator) list.push([['Z'], 'Take back the last attack']);
  if (!o.online) list.push([['1', '2', '3'], 'Speed: normal, fast, instant'], [['R'], 'Start again']);
  if (!o.spectator) list.push([['S'], 'Surrender']);
  if (o.online) list.push([['T'], 'Write to the others']);
  list.push(
    [['Drag'], 'Move over the map'],
    [['Wheel', '+', '−'], 'Nearer and farther'],
    [['0'], 'The whole map, and back'],
    [['V'], '2D map or 3D world'],
    [['M'], 'Sound on and off'],
    [['H', '?'], 'This help'],
    [['Esc'], 'Let go, close, leave'],
  );
  return h(
    'div',
    { class: 'help-keys' },
    list.map(([k, text]) => h('div', {}, h('span', {}, k.map(keycap)), h('span', {}, text))),
  );
};

/** The rules in five pictures, what the extras do, and the keys. H closes it again. */
export function openHelp(o: HelpOptions = {}): Dialog {
  const page = h('div', { class: 'help-body' }),
    pages = { rules, powers, keys: () => keys(o) },
    first = o.page ?? 'rules';
  const show = (p: keyof typeof pages) => {
    fill(page, pages[p]());
    page.parentElement?.scrollTo?.(0, 0);
  };
  const bar = tabs({
    tabs: [
      { value: 'rules' as const, label: 'Rules', icon: 'scroll' },
      { value: 'powers' as const, label: 'Extras', icon: 'charge' },
      { value: 'keys' as const, label: 'Keys', icon: 'keys' },
    ],
    value: first,
    onChange: show,
  });
  show(first);
  const d = dialog({
    title: 'How to Play',
    icon: 'help',
    wide: true,
    class: 'help',
    body: page,
    actions: [{ label: 'Understood', kind: 'primary', icon: 'check' }],
  });
  d.el.querySelector('.dw-body')!.before(bar.el);
  d.el.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' || e.key === '?') {
      e.preventDefault();
      e.stopPropagation();
      d.close();
    }
  });
  return d;
}
