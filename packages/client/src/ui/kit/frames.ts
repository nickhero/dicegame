import { rampCss, playerCss, type RampName } from '../../world/core/ramps';
import { cssUrl, picture } from './paint';

/**
 * One language with the board: whatever can be touched is a tile, a flat face with light on its upper edge and a dark
 * side below, like the lands and the dice. Whatever only holds things is a dark, quiet slab. Gold means: you can act.
 */
const of =
  (name: RampName) =>
  (step: number): string =>
    rampCss(name, step);
const gold = of('gold');
const crimson = (step: number): string => playerCss(1, step);
const LINE = '#070b1a';

interface Look {
  light: string;
  face: string;
  side: string;
  line?: string;
}
/** How far the corners are set back, line by line. */
const ROUND = [2, 1];

/** A tile of `n` pixels with a side of `lip` pixels. Pressed, it lies lower and its side is gone. */
const tile = (look: Look, { n = 24, lip = 3, pressed = false } = {}): string =>
  picture(n, n, (b) => {
    const top = pressed ? Math.max(1, lip - 1) : 0,
      side = pressed ? 1 : lip,
      has = (x: number, y: number) => {
        const r = Math.min(y - top, n - 1 - y);
        return r >= 0 && Math.min(x, n - 1 - x) >= (ROUND[r] ?? 0);
      };
    for (let y = top; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (!has(x, y)) continue;
        const edge = !has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1);
        b.px(x, y, edge ? (look.line ?? LINE) : y >= n - 1 - side ? look.side : y === top + 1 ? look.light : look.face);
      }
  });

const SLAB: Look = { light: '#33466f', face: '#141d36', side: '#0c1226' };
const BUTTONS: Record<string, Look> = {
  plain: { light: '#6480ba', face: '#334776', side: '#1b284b' },
  'plain-hover': { light: '#86a2da', face: '#41598f', side: '#22325c' },
  primary: { light: '#ffeeb0', face: '#f3c14c', side: '#a96c2c' },
  'primary-hover': { light: '#fffbe0', face: '#ffd768', side: '#bd7d34' },
  danger: { light: '#f0745c', face: '#bc3a3e', side: '#651d33' },
  'danger-hover': { light: '#ffab8c', face: '#dd4b43', side: '#7b2338' },
};
const NOTES: Record<string, Look> = {
  info: { light: '#6aa5f5', face: '#2450a8', side: '#1b3873' },
  success: { light: '#7cc765', face: '#2f7a4b', side: '#1d4d3d' },
  warning: { light: '#f7cb58', face: '#8c5a24', side: '#5a3620' },
  error: { light: '#f0745c', face: '#96283a', side: '#651d33' },
};

/** A hollow for text, sliders and groups of buttons. */
const well = (rim: string, floor = '#0a1022'): string =>
  picture(12, 12, (b) => {
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 12; x++) {
        const r = Math.min(y, 11 - y),
          c = Math.min(x, 11 - x);
        if (c < (ROUND[r] ?? 0) - 1) continue;
        b.px(x, y, r === 0 || c === 0 || r + c === 1 ? rim : y === 1 ? '#050814' : floor);
      }
  });

const knob = (look: Look): string => tile(look, { n: 10, lip: 2 });
const slot = (on: boolean): string =>
  picture(24, 12, (b) => {
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 24; x++) {
        const r = Math.min(y, 11 - y),
          c = Math.min(x, 23 - x);
        if (c < (ROUND[r] ?? 0)) continue;
        const edge = r === 0 || c === 0 || c === (ROUND[r] ?? -1);
        b.px(x, y, edge ? (on ? gold(2) : '#33466f') : on ? '#8c5a24' : '#0a1022');
      }
  });
const focus = () =>
  picture(15, 15, (b) => {
    for (let i = 0; i < 5; i++)
      for (const [x, y] of [
        [i, 0],
        [0, i],
        [14 - i, 0],
        [14, i],
        [i, 14],
        [0, 14 - i],
        [14 - i, 14],
        [14, 14 - i],
      ])
        b.px(x, y, i < 4 ? gold(6) : gold(4));
  });
const arrow = (c: string) =>
  picture(9, 6, (b) => b.art(['#########', '.#######.', '..#####..', '...###...', '....#....'], { '#': c }));
/** The short golden line under a title. */
const flourish = (): string =>
  picture(48, 7, (b) => {
    b.rect(14, 3, 20, 1, gold(5));
    b.rect(14, 4, 20, 1, gold(2));
  });

/** Paints everything and names it for the style sheet: `--frame-…`, `--btn-…`, `--pic-…`. */
export function installFrames(root: HTMLElement = document.documentElement): void {
  if (!picture(1, 1, () => {})) return;
  const set = (name: string, data: string) => root.style.setProperty(`--${name}`, cssUrl(data));
  set('frame-slab', tile(SLAB, { lip: 2 }));
  for (const [name, look] of Object.entries(BUTTONS))
    for (const pressed of [false, true]) set(`btn-${name}${pressed ? '-down' : ''}`, tile(look, { pressed }));
  for (const [name, look] of Object.entries(NOTES)) set(`frame-note-${name}`, tile(look, { lip: 2 }));
  set('frame-well', well('#33466f'));
  set('frame-well-focus', well(gold(5)));
  set('frame-well-bad', well(crimson(4)));
  set('frame-focus', focus());
  set('pic-knob', knob({ light: '#cbd6ee', face: '#8fa1c9', side: '#4e5f8c' }));
  set('pic-knob-on', knob(BUTTONS['primary-hover']));
  set('pic-slot', slot(false));
  set('pic-slot-on', slot(true));
  set('pic-thumb', tile(BUTTONS.primary, { n: 12 }));
  set('pic-thumb-hover', tile(BUTTONS['primary-hover'], { n: 12 }));
  set('pic-arrow', arrow(gold(5)));
  set('pic-flourish', flourish());
}
