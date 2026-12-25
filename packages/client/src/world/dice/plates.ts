export const SMALL = [
  '.####. ##..## ##..## ##..## ##..## ##..## ##..## .####.',
  '..##.. .###.. ####.. ..##.. ..##.. ..##.. ..##.. ######',
  '.####. ##..## ....## ...##. ..##.. .##... ##.... ######',
  '.####. ##..## ....## ..###. ....## ....## ##..## .####.',
  '...##. ..###. .####. ##.##. ##.##. ###### ...##. ...##.',
  '###### ##.... #####. ....## ....## ....## ##..## .####.',
  '..###. .##... ##.... #####. ##..## ##..## ##..## .####.',
  '###### ....## ....## ...##. ..##.. ..##.. ..##.. ..##..',
  '.####. ##..## ##..## .####. ##..## ##..## ##..## .####.',
  '.####. ##..## ##..## ##..## .##### ....## ...##. .###..',
  '...... ..##.. ..##.. ###### ###### ..##.. ..##.. ......',
].map((d) => d.split(' '));
/** For towers that are drawn large. Plates never say anything but 1 to 8. */
export const LARGE = [
  '',
  '..###... .####... #####... ..###... ..###... ..###... ..###... ..###... ..###... ######## ########',
  '.######. ######## ###..### .....### ....#### ...####. ..####.. .####... ####.... ######## ########',
  '.######. ######## ###..### .....### ...####. ...####. .....### .....### ###..### ######## .######.',
  '....#### ...##### ..###### .###.### ###..### ###..### ######## ######## .....### .....### .....###',
  '######## ######## ###..... ###..... #######. ######## .....### .....### ###..### ######## .######.',
  '..#####. .######. ###..... ###..... #######. ######## ###..### ###..### ###..### ######## .######.',
  '######## ######## .....### ....#### ....###. ...####. ...###.. ..####.. ..###... ..###... ..###...',
  '.######. ######## ###..### ###..### .######. .######. ###..### ###..### ###..### ######## .######.',
].map((d) => d.split(' '));
export const PLUS = 10;

const BODY = '..##########..';
/**
 * The outline of the plate says whose it is without any colour. In the order of the signs on the crests: battlements,
 * two fangs, a round tree on its trunk, rays, four petals, a breaking wave, a flame, a star; at last the plain one of nobody.
 */
const OUTLINES: readonly (readonly string[])[] = [
  [
    '.###.####.###.',
    '.###.####.###.',
    '.############.',
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    '.############.',
    '.############.',
    '',
  ],
  [
    '',
    '.############.',
    '.############.',
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    '.#####..#####.',
    '.####....####.',
    '..##......##..',
  ],
  [
    '....######....',
    '..##########..',
    '.############.',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '.############.',
    '.############.',
    BODY,
    BODY,
    '.....####.....',
    '.....####.....',
    '....######....',
  ],
  [
    '......##......',
    '.#...####...#.',
    BODY,
    BODY,
    BODY,
    BODY,
    '.############.',
    '##############',
    '##############',
    '.############.',
    BODY,
    BODY,
    BODY,
    BODY,
    '.#...####...#.',
    '......##......',
  ],
  [
    '..###....###..',
    '.#####..#####.',
    '##############',
    '##############',
    '##############',
    '.############.',
    BODY,
    BODY,
    BODY,
    BODY,
    '.############.',
    '##############',
    '##############',
    '##############',
    '.#####..#####.',
    '..###....###..',
  ],
  [
    '......######..',
    '....##########',
    '..#########.##',
    '.##########..#',
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    '.############.',
    '##############',
    '.##..####..##.',
  ],
  [
    '......#.......',
    '.....##...#...',
    '..#########...',
    BODY,
    '.###########..',
    '.############.',
    '.############.',
    '.############.',
    '.############.',
    '.############.',
    '.############.',
    '.############.',
    '.############.',
    BODY,
    '...########...',
    '',
  ],
  [
    '......##......',
    '.....####.....',
    '....######....',
    '##############',
    '##############',
    '.############.',
    BODY,
    BODY,
    BODY,
    BODY,
    BODY,
    '.############.',
    '.############.',
    '######..######',
    '####......####',
    '##..........##',
  ],
  ['', '', '...########...', BODY, BODY, BODY, BODY, BODY, BODY, BODY, BODY, BODY, BODY, '...########...', '', ''],
];
export const NOBODY = OUTLINES.length - 1;
/** Large plates are the small ones with these columns and rows doubled: what sticks out stays as it is. */
const WIDER = [6, 7],
  HIGHER = [5, 7, 10];
const twice = <T>(list: readonly T[], at: readonly number[]): T[] =>
  list.flatMap((x, i) => (at.includes(i) ? [x, x] : [x]));

/** One cell of the atlas in pixels; every plate stands in the middle of its own. */
export const W = 20,
  H = 23;
const GLYPHS = SMALL.length,
  SHAPES = OUTLINES.length;
/** Rows of the atlas: the small plates, the large ones, digits with only an outline. */
export const ROWS = SHAPES * 2 + 1,
  BARE = SHAPES * 2;
/** Values in the atlas. */
export const NOTHING = 0,
  FILL = 1,
  INK = 2,
  PLATE = 3,
  EDGE = 4,
  SHADE = 5;
export const SIZE = { width: GLYPHS * W, height: ROWS * H } as const;
/** Half of the room a plate needs, in pixels; its dark line may touch its neighbours. */
export const HALF = { small: { w: 7, h: 8 }, large: { w: 8, h: 10 } } as const;

export const plateRow = (owner: number, large: boolean): number =>
  (owner < 0 ? NOBODY : owner % NOBODY) + (large ? SHAPES : 0);

type Mask = (x: number, y: number) => boolean;
const maskOf =
  (rows: readonly string[], left: number, top: number): Mask =>
  (x, y) =>
    rows[y - top]?.[x - left] === '#';
const beside = (on: Mask, x: number, y: number): boolean =>
  on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1);

let drawn: Uint8Array | null = null;
/** All plates with all digits, one byte per pixel, from the top down. Drawn once, the same for every board. */
export function drawPlates(): Uint8Array {
  if (drawn) return drawn;
  const data = new Uint8Array(SIZE.width * SIZE.height),
    cell = (g: number, row: number, at: (x: number, y: number) => number) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data[(row * H + y) * SIZE.width + g * W + x] = at(x, y);
    };
  for (const large of [false, true])
    OUTLINES.forEach((rows, shape) => {
      const art = large ? twice(rows, HIGHER).map((r) => twice([...r], WIDER).join('')) : rows,
        wide = large ? 16 : 14,
        left = (W - wide) / 2,
        top = Math.floor((H - art.length) / 2),
        body = maskOf(art, left, top);
      const line: Mask = (x, y) => !body(x, y) && beside(body, x, y),
        solid: Mask = (x, y) => body(x, y) || line(x, y);
      const empty = Uint8Array.from({ length: W * H }, (_, i) => {
        const x = i % W,
          y = Math.floor(i / W);
        if (body(x, y)) return beside(line, x, y) ? EDGE : PLATE;
        if (line(x, y)) return INK;
        // the shadow falls down, so the plate stands off from whatever is behind it
        return beside(solid, x, y) || solid(x, y - 2) ? SHADE : NOTHING;
      });
      (large ? LARGE : SMALL).slice(0, 9).forEach((digit, g) => {
        const on = maskOf(digit, left + 4, top + 4);
        cell(g, plateRow(shape === NOBODY ? -1 : shape, large), (x, y) => (on(x, y) ? FILL : empty[y * W + x]));
      });
    });
  SMALL.forEach((digit, g) => {
    const on = maskOf(digit, 7, 7),
      near: Mask = (x, y) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => on(x + i, y + j)));
    cell(g, BARE, (x, y) => (on(x, y) ? FILL : near(x, y) ? INK : NOTHING));
  });
  return (drawn = data);
}
