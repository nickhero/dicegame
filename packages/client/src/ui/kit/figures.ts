import { playerCss, rampCss } from '../../world/core/ramps';
import { h } from './dom';
import { cssUrl, emboss, picture, rule } from './paint';
import { SIGILS, SIGIL_NAMES } from './sigils';

const SHIELD = [
  '.............',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '.###########.',
  '..#########..',
  '...#######...',
  '....#####....',
  '.....###.....',
  '.............',
];

const crestPicture = (player: number) =>
  picture(13, 15, (b) => {
    const on = (x: number, y: number) => SHIELD[y]?.[x] === '#',
      c = (s: number) => playerCss(player, s),
      sign = player < 0 ? [] : SIGILS[player % SIGILS.length];
    emboss(b, on, { base: c(3), light: c(6), shade: c(1), line: rampCss('ink', 0) });
    sign.forEach((row, y) => {
      for (let x = 0; x < 9; x++)
        if (row[x] === '#') {
          if (sign[y + 1]?.[x] !== '#') b.px(x + 2, y + 3, c(1));
          b.px(x + 2, y + 2, c(7));
        }
    });
  });
/** The coat of arms of a player: colour and sign. 13x15 pixels at scale 1; -1 = nobody. */
export function crest(player: number, o: { scale?: number } = {}): HTMLElement {
  const key = player < 0 ? 'none' : String(player % SIGILS.length);
  rule(`.dw-crest-${key}`, () => `background-image:${cssUrl(crestPicture(player))}`);
  return h('span', {
    class: `dw-crest dw-crest-${key}`,
    role: 'img',
    'aria-label': player < 0 ? 'Nobody' : SIGIL_NAMES[player % SIGIL_NAMES.length],
    style: o.scale && o.scale !== 1 ? { '--crest-scale': String(o.scale) } : {},
  });
}

/** Where the dots of a die are, on a 3x3 grid. */
export const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};
const facePicture = (value: number, player: number) =>
  picture(14, 14, (b) => {
    const c = (s: number) => playerCss(player, s),
      n = 13;
    for (let y = 0; y <= n; y++)
      for (let x = 0; x <= n; x++) {
        const ex = Math.min(x, n - x),
          ey = Math.min(y, n - y);
        if (ex + ey < 2) continue;
        b.px(
          x,
          y,
          ex + ey === 2 || !ex || !ey
            ? rampCss('ink', 0)
            : y === 1 || x === 1
              ? c(5)
              : y >= n - 1 || x === n - 1
                ? c(1)
                : y === n - 2
                  ? c(2)
                  : c(3),
        );
      }
    for (const [px, py] of PIPS[value] ?? []) {
      const x = 3 + px * 3,
        y = 3 + py * 3;
      b.rect(x, y, 2, 2, c(7));
      b.rect(x, y + 1, 2, 1, c(6));
    }
  });
/** The face of a die, 1..6, in the colour of a player (-1 = grey). 14x14 pixels at scale 1. */
export function dieFace(value: number, player: number, o: { scale?: number } = {}): HTMLElement {
  const v = Math.max(1, Math.min(6, Math.round(value))),
    key = `${v}-${player < 0 ? 'none' : player % SIGILS.length}`;
  rule(`.dw-die-${key}`, () => `background-image:${cssUrl(facePicture(v, player))}`);
  return h('span', {
    class: `dw-die dw-die-${key}`,
    role: 'img',
    'aria-label': String(v),
    style: o.scale && o.scale !== 1 ? { '--die-scale': String(o.scale) } : {},
  });
}
