/**
 * The dice of a land on the map, painted pixel by pixel: a stack of enamelled dice in the colour of their ruler,
 * the same dice that roll in a fight. The uppermost shows how many they are in ivory; a full stack is rimmed with gold and crowned.
 */

import { LARGE, SMALL } from '../dice/plates';

/** 1 to 8 with serifs, ten wide and fourteen high: the loudest thing on the board. */
const HUGE = [
  '',
  '....###... ...####... ..#####... .######... .##.###... ....###... ....###... ....###... ....###... ....###... ....###... ...#####.. ..#######. ..#######.',
  '..#####... .#######.. ###..####. ##....###. ###...###. .#....###. .....###.. ....###... ...###.... ..###...#. .###....## ########## ########## ###.#####.',
  '.########. .########. .##...###. .#...###.. ....###... ...#####.. ....#####. ......#### .......### .#.....### ###....### ###...#### .########. ..#####...',
  '.....###.. ....####.. ...#####.. ..######.. ..##.###.. .##..###.. ##...###.. ##...###.. ########## ########## .....###.. .....###.. ...######. ...######.',
  '.########. .########. .##....##. .##....... .##....... .#######.. .########. .##...#### .......### .#.....### ###....### ###...#### .########. ..#####...',
  '...#####.. ..#######. .####..##. .###...... ###....... ###.####.. #########. ####..#### ###....### ###....### ###....### .###..###. .########. ...####...',
  '########## ########## ##.....### #......##. ......###. .....###.. .....###.. ....###... ....###... ...####... ...###.... ...###.... ..#####... ..#####...',
  '..######.. .###..###. ###....### ###....### .###..###. ..######.. .########. ####..#### ###....### ###....### ###....### ####..#### .########. ..######..',
];
const DIGITS = [SMALL, LARGE, HUGE.map((d) => d.split(' '))].map((set) => set.slice(0, 9));
/** Signs of the power-ups in the order of `RELIC_TYPES`: a shield, a bolt, a hammer, a plus. */
const POWERS = [
  '####### ####### ####### .#####. .#####. ..###.. ...#...',
  '...###. ..###.. .###... ####### ...###. ..###.. .##....',
  '####### ####### ####### ..###.. ...#... ...#... ...#...',
  '..###.. ..###.. ####### ####### ####### ..###.. ..###..',
].map((d) => d.split(' '));
const CROWN = ['..#...#...#..', '.###.###.###.', '.###########.', '.###########.', '..#########..'];

/** A die on the board: how wide, which digits, how much each further die adds below it. Pixels of the picture. */
export interface Cut {
  size: number;
  face: 0 | 1 | 2;
  step: number;
  /** Pixels of the picture per pixel of the die. */
  zoom: number;
}
/** What fits where a unit has `n` pixels. Coming nearer gives room to the land, not to the dice: they grow much more slowly. Always whole pixels. */
export function cutFor(n: number): Cut {
  const zoom = n < 96 ? 1 : 2,
    size = Math.max(11, Math.min(27, Math.round(4.1 * (n / zoom) ** 0.42)));
  if (size >= 20) return { size, face: 2, step: 4, zoom };
  if (size >= 15) return { size, face: 1, step: 3, zoom };
  return { size, face: 0, step: 2, zoom };
}

/** What a pixel is made of. The colour is a step of a ramp: the ruler's own, bone or gold. */
export const Stuff = { none: 0, ruler: 1, bone: 2, gold: 3, ink: 4, shadow: 5 } as const;
type Put = (x: number, y: number, stuff: number, step: number) => void;

/** Air around the stack, for its shadow, its crown and the sign of a power-up. */
export const MARGIN = 10;
/** Some dice lie a little askew: they were put there by hand. */
const ASKEW = [0, 1, -1, 0, 1, 0, -1, 0];
/** Where the pips are on the side of a die, in shares of its width. */
const PIPS = [[0.5], [0.33, 0.67], [0.24, 0.5, 0.76], [0.33, 0.67], [0.2, 0.4, 0.6, 0.8]];

const inside = (x: number, y: number, w: number, h: number, r: number): boolean => {
  const dx = Math.max(0, r - x - 0.5, x + 0.5 + r - w),
    dy = Math.max(0, r - y - 0.5, y + 0.5 + r - h);
  return x >= 0 && y >= 0 && x < w && y < h && dx + dy <= r - 0.5;
};

/** `n` dice; the face of the uppermost has its upper left corner at 0, 0, and y runs down. */
function stack(put: Put, n: number, { size: S, step, face }: Cut): void {
  const round = face ? 3 : 2,
    side = step - 1,
    tall = S + (n - 1) * step + side,
    full = n > 7;
  for (let y = 0; y < tall + 4; y++)
    for (let x = 0; x < S + 6; x++)
      if (inside(x - 3, y - 3, S + 1, tall, round + 1)) put(x, y, Stuff.shadow, face ? 3 : 3);
  for (let k = n - 1; k >= 0; k--) {
    const at = k && face ? ASKEW[k] : 0,
      down = k * step,
      h = S + side;
    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= S; x++) {
        if (!inside(x + 1, y + 1, S + 2, h + 2, round + 1)) continue;
        if (!inside(x, y, S, h, round)) {
          put(x + at, y + down, Stuff.ink, 0);
          continue;
        }
        const row = y - S;
        put(x + at, y + down, Stuff.ruler, row < 0 ? 5 : side > 1 && row === side - 1 ? 2 : 3);
      }
    if (face === 0) continue;
    for (const p of PIPS[(k * 3 + n) % PIPS.length])
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < side - 1; b++) {
          const x = Math.round(p * S) - 1 + a;
          put(x + at, S + b + down, Stuff.bone, b ? 4 : 6);
        }
  }
  // the face: a lit rim around a hollow in which the number lies
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      if (!inside(x, y, S, S, round)) continue;
      const e = Math.min(x, y, S - 1 - x, S - 1 - y),
        lit = y === 0 || x === 0,
        rim = face ? 2 : 1;
      if (e < 1) put(x, y, full ? Stuff.gold : Stuff.ruler, lit ? 6 : full ? 3 : 4);
      else if (e < rim) put(x, y, full ? Stuff.gold : Stuff.ruler, full ? 4 : lit ? 5 : 4);
      else {
        const shade = y === rim || x === rim;
        put(x, y, Stuff.ruler, shade ? 1 : x + y < S ? 2 : 1);
      }
    }
  if (!full) return;
  const left = Math.floor((S - CROWN[0].length) / 2);
  CROWN.forEach((line, y) =>
    [...line].forEach((c, x) => {
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, -1],
      ])
        if (c === '#' && CROWN[y + dy]?.[x + dx] !== '#') put(left + x + dx, y - 5 + dy, Stuff.ink, 0);
      if (c === '#') put(left + x, y - 5, Stuff.gold, y === 0 ? 7 : y === 4 ? 3 : x < 5 ? 6 : 5);
    }),
  );
  for (const x of [3, 6, 9]) put(left + x, -2, Stuff.ruler, 5);
}

export interface Sheet {
  /** Two bytes a pixel: what it is made of, and its step. */
  data: Uint8Array;
  /** One cell for each number of dice, 0 (empty) to 8. */
  cell: { w: number; h: number };
}
/** All stacks of a cut in one row. The lowest die stands at the bottom of its cell. */
export function paintStacks(cut: Cut): Sheet {
  const { size, step } = cut,
    w = size + 2 * MARGIN,
    h = size + 8 * step + 2 * MARGIN,
    data = new Uint8Array(w * 9 * h * 2);
  for (let n = 1; n < 9; n++) {
    const top = MARGIN + (8 - n) * step;
    stack(
      (x, y, stuff, tone) => {
        const i = ((y + top) * w * 9 + n * w + x + MARGIN) * 2;
        data[i] = stuff;
        data[i + 1] = tone;
      },
      n,
      cut,
    );
  }
  return { data, cell: { w, h } };
}

/** The cells of the digits: wide enough for the largest and the dark line around it. */
export const GLYPH = 16;
export const GLYPH_SIZE: readonly (readonly [w: number, h: number])[] = [
  [6, 8],
  [8, 11],
  [10, 14],
];
/** Rows 0 to 2: 1 to 8 in ivory, lit from above, in all three sizes. Row 3: the signs of the power-ups, 1 to 4. */
export function paintDigits(): Uint8Array {
  const data = new Uint8Array(GLYPH * 9 * GLYPH * 4 * 2);
  [...DIGITS, [[], ...POWERS]].forEach((set, row) =>
    set.forEach((glyph, n) => {
      if (!n) return;
      const on = (x: number, y: number) => glyph[y]?.[x] === '#',
        put: Put = (x, y, stuff, tone) => {
          const i = ((row * GLYPH + y + 1) * GLYPH * 9 + n * GLYPH + x + 1) * 2;
          data[i] = stuff;
          data[i + 1] = tone;
        };
      for (let y = -1; y <= glyph.length; y++)
        for (let x = -1; x <= (glyph[0]?.length ?? 0); x++)
          if (on(x, y)) put(x, y, Stuff.bone, !on(x, y - 1) ? 7 : y < glyph.length * 0.6 ? 6 : 5);
          else if (row < 3 && (on(x - 1, y - 1) || on(x, y - 1) || on(x - 1, y) || on(x + 1, y) || on(x, y + 1)))
            put(x, y, Stuff.ink, 0);
    }),
  );
  return data;
}
