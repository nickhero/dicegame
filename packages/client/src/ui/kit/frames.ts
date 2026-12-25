import { rampCss, playerCss, type RampName } from '../../world/core/ramps';
import { cssUrl, emboss, grain, inMask, picture, type Brush, type Mask } from './paint';

const of =
  (name: RampName) =>
  (step: number): string =>
    rampCss(name, step);
const wood = of('wood'),
  gold = of('gold'),
  iron = of('iron'),
  ink = of('ink'),
  bone = of('bone'),
  slate = of('slate');
const crimson = (step: number): string => playerCss(1, step);

type Side = 0 | 1 | 2 | 3; // top, left, bottom, right
/** A square ring of nested lines. Each line has a colour for top, left, bottom and right; the corners are cut by `cut` pixels. */
function ring(
  b: Brush,
  lines: readonly (string | readonly string[] | ((x: number, y: number, side: Side) => string))[],
  cut: number,
): void {
  const n = b.w - 1;
  for (let y = 0; y <= n; y++)
    for (let x = 0; x <= n; x++) {
      const t = y,
        l = x,
        bo = n - y,
        r = n - x,
        corner = Math.min(t, bo) + Math.min(l, r);
      if (corner < cut) continue;
      const d = Math.min(t, l, bo, r, corner - cut),
        line = lines[d];
      if (line === undefined) continue;
      const m = Math.min(t, l, bo, r),
        side: Side = m === t ? 0 : m === l ? 1 : m === bo ? 2 : 3;
      b.px(x, y, typeof line === 'string' ? line : typeof line === 'function' ? line(x, y, side) : line[side]);
    }
}
/** The same corner piece in all four corners. */
function corners(b: Brush, mask: Mask, c: { base: string; light: string; shade: string; line?: string }): void {
  const has = inMask(mask),
    n = b.w - 1,
    half = b.w / 2;
  emboss(b, (x, y) => has(x < half ? x : n - x, y < half ? y : n - y), c);
}

const BRACKET: Mask = [
  '................',
  '.#############..',
  '.##############.',
  '.#############..',
  '.############...',
  '.######.........',
  '.#####...##.....',
  '.####...#..#....',
  '.####..#...#....',
  '.####..#..##....',
  '.####...##......',
  '.####...........',
  '.###............',
  '..#.............',
];

const WOOD = () =>
  picture(48, 48, (b) => {
    // long fibres that run along the beam and end somewhere else in every line
    const beam = (x: number, y: number, side: Side) => {
      const along = side % 2 ? y : x,
        across = side % 2 ? x : y,
        g = grain(((along + across * 5) >> 3) & 1, across, 3);
      return wood((side > 1 ? 3 : 4) + (g > 0.62 ? 1 : g < 0.3 ? -1 : 0));
    };
    ring(
      b,
      [
        ink(0),
        [wood(7), wood(6), wood(4), wood(4)],
        beam,
        beam,
        beam,
        beam,
        [wood(2), wood(2), wood(5), wood(5)],
        ink(0),
        [gold(3), gold(3), gold(5), gold(5)],
        [ink(0), ink(0), ink(3), ink(3)],
      ],
      2,
    );
    corners(b, BRACKET, { base: gold(4), light: gold(6), shade: gold(2), line: ink(0) });
    for (const x of [3, 43])
      for (const y of [3, 43]) {
        b.rect(x, y, 2, 2, gold(1));
        b.px(x, y, gold(7));
      }
  });

const PLAIN = () =>
  picture(24, 24, (b) => {
    ring(b, [ink(0), [slate(5), slate(4), slate(2), slate(2)], [slate(3), slate(2), slate(1), slate(1)], ink(0)], 1);
    const boss: Mask = ['.....', '.###.', '.###.', '.###.', '.....'];
    corners(b, boss, { base: gold(4), light: gold(6), shade: gold(2), line: ink(0) });
  });

const PARCHMENT = () =>
  picture(48, 48, (b) => {
    const n = 47;
    for (let y = 0; y <= n; y++)
      for (let x = 0; x <= n; x++) {
        const m = Math.min(x, y, n - x, n - y),
          c = Math.min(y, n - y) + Math.min(x, n - x),
          side = m === y || m === n - y,
          along = side ? x : y;
        const worn = grain((along % 16) >> 1, m === y || m === x ? 1 : 2, 5) > 0.55 ? 1 : 0,
          d = Math.min(m, c - 5) - (c < 16 ? 0 : worn);
        if (d < 0) continue;
        b.px(
          x,
          y,
          d === 0
            ? wood(1)
            : d === 1
              ? bone(m === n - y || m === n - x ? 2 : 3)
              : d === 2
                ? bone(4)
                : d === 3 && grain(x, y, 9) > 0.4
                  ? bone(4)
                  : bone(5),
        );
      }
  });

/** A plate that stands out by a lip of `lip` pixels. Pressed, it sits lower and the lip is gone. */
function plate(
  c: { line: string; light: string; face: string; low: string; lip: string; deep: string },
  pressed: boolean,
): string {
  return picture(24, 24, (b) => {
    const top = pressed ? 2 : 0,
      lip = pressed ? 1 : 3,
      bottom = 23 - lip;
    for (let y = top; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        const ex = Math.min(x, 23 - x),
          ey = Math.min(y - top, 23 - y);
        if (ex + ey < 2) continue;
        const edge = ex === 0 || ey === 0 || ex + ey === 2,
          lower = y > 13 || (y === 13 && x % 2 === 0);
        b.px(
          x,
          y,
          edge
            ? c.line
            : y > bottom - 1
              ? y === 22
                ? c.deep
                : c.lip
              : y === top + 1
                ? c.light
                : ex === 1
                  ? x < 12
                    ? c.light
                    : c.low
                  : lower
                    ? c.low
                    : c.face,
        );
      }
  });
}
const PLATES: Record<string, readonly [string, string, string, string, string, string]> = {
  plain: [ink(0), slate(5), slate(3), slate(2), slate(1), slate(0)],
  'plain-hover': [ink(0), slate(6), slate(4), slate(3), slate(2), slate(1)],
  primary: [gold(0), gold(7), gold(5), gold(4), gold(2), gold(1)],
  'primary-hover': [gold(0), '#ffffff', gold(6), gold(5), gold(3), gold(1)],
  danger: [crimson(0), crimson(5), crimson(3), crimson(2), crimson(1), crimson(0)],
  'danger-hover': [crimson(0), crimson(6), crimson(4), crimson(3), crimson(2), crimson(0)],
};

const PLANK_W = 104;
/** A sawn board with rough ends and two nails. The grain closes after 80 pixels, so long boards show no seam. */
const plank = (hover: boolean, pressed: boolean) =>
  picture(PLANK_W, 32, (b) => {
    const s = hover ? 1 : 0,
      top = pressed ? 2 : 0,
      lip = pressed ? 1 : 4,
      w = PLANK_W - 1;
    for (let y = top; y < 32; y++)
      for (let x = 0; x <= w; x++) {
        const left = grain(0, y >> 1, 21) > 0.5 ? 1 : 0,
          right = grain(1, y >> 1, 22) > 0.5 ? 1 : 0,
          ex = Math.min(x - left, w - right - x),
          ey = Math.min(y - top, 31 - y);
        if (ex < 0 || ex + ey < 1) continue;
        const row = y - top,
          along = (x + 80 + row * 29) % 80,
          g = grain(Math.floor(along / 16), row, 31),
          line = ex === 0 || ey === 0;
        b.px(
          x,
          y,
          line
            ? wood(0)
            : y > 30 - lip
              ? wood(y === 30 ? 1 : 2)
              : y === top + 1
                ? wood(6 + s)
                : y === 30 - lip
                  ? wood(2 + s)
                  : ex === 1
                    ? wood(x < 24 ? 5 + s : 3)
                    : wood((g > 0.74 ? 5 : g < 0.28 ? 3 : 4) + s),
        );
      }
    for (const x of [5, w - 7]) {
      const y = top + 8;
      b.rect(x, y, 3, 3, iron(2));
      b.rect(x, y, 2, 2, iron(5));
      b.px(x, y, iron(7));
      b.rect(x, y + 3, 3, 1, wood(1));
    }
  });

/** A hollow for text, sliders and groups of buttons. */
const well = (rim: string, foot: string, floor = ink(1), dark = ink(0)) =>
  picture(12, 12, (b) => {
    b.rect(1, 1, 10, 10, floor);
    ring(
      b,
      [
        [dark, dark, rim, rim],
        [foot, foot, floor, floor],
        [dark, dark, floor, floor],
      ],
      1,
    );
  });

/** A cloth banner on a rail. */
const banner = (on: boolean) =>
  picture(24, 24, (b) => {
    const c = on ? crimson : slate,
      s = on ? 3 : 1;
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        const ex = Math.min(x, 23 - x),
          hem = 23 - y;
        b.px(
          x,
          y,
          ex === 0 || hem === 0
            ? ink(0)
            : y < 2
              ? y
                ? gold(2)
                : gold(on ? 6 : 4)
              : ex === 1 || hem === 1
                ? gold(on ? 5 : 2)
                : hem === 2 || ex === 2
                  ? c(s - 1)
                  : y === 2
                    ? c(s - 1)
                    : ex === 4
                      ? c(s + 1)
                      : c(s),
        );
      }
  });

/** A ribbon with cut ends. The notch is in the corners, so it stays sharp when the ribbon grows. */
const ribbon = (c: (step: number) => string) =>
  picture(48, 28, (b) => {
    for (let y = 0; y < 28; y++)
      for (let x = 0; x < 48; x++) {
        const ex = Math.min(x, 47 - x);
        if (ex < 9) {
          // the ends hang lower and further back
          const ty = y - 5;
          if (ty < 0) continue;
          const depth = Math.min(ty, 22 - ty, 7);
          if (ex < depth) continue;
          b.px(x, y, ex === depth || ty === 0 || ty === 22 ? c(0) : ex > 6 ? c(1) : ty === 1 ? c(3) : c(2));
        } else if (y < 24)
          b.px(
            x,
            y,
            ex === 9 || y === 0 || y === 23
              ? c(0)
              : y === 1
                ? c(6)
                : y === 3 || y === 20
                  ? gold(4)
                  : y === 22
                    ? c(2)
                    : c(3),
          );
      }
  });

const CHAIN: Mask = ['..+#..', '.+..#.', '.+..-.', '.#..-.', '..#-..', '..+-..', '..#-..', '..+-..'];
const TILES = {
  chain: () =>
    picture(6, 8, (b) => {
      const has = (x: number, y: number) => (CHAIN[(y + 8) % 8]?.[x] ?? '.') !== '.';
      b.art(CHAIN, { '+': iron(6), '#': iron(4), '-': iron(2) });
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 6; x++) if (!has(x, y) && (has(x - 1, y) || has(x + 1, y))) b.px(x, y, ink(0));
    }),
  night: () =>
    picture(16, 16, (b) => {
      b.rect(0, 0, 16, 16, '#17162f');
      for (let i = 0; i < 16; i++) {
        b.px(i, (i + 8) % 16, '#1d1c3a');
        b.px(15 - i, (i + 8) % 16, '#1d1c3a');
      }
      b.art(['.#.', '###', '.#.'], { '#': '#24234a' }, 7, 7);
      b.px(8, 8, '#33326b');
    }),
  paper: () =>
    picture(32, 32, (b) => {
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          const g = grain(x >> 1, y, 41);
          b.px(x, y, g > 0.95 ? bone(4) : g < 0.06 ? bone(6) : bone(5));
        }
    }),
  planks: () =>
    picture(48, 24, (b) => {
      for (let y = 0; y < 24; y++)
        for (let x = 0; x < 48; x++) {
          const row = y % 12,
            seam = x === (y < 12 ? 9 : 33),
            g = grain(x >> 3, y, 51);
          b.px(
            x,
            y,
            row === 11 || seam ? wood(0) : row === 0 ? wood(3) : g > 0.8 ? wood(3) : g < 0.2 ? wood(1) : wood(2),
          );
        }
    }),
};

const BALL: Mask = ['..####..', '.######.', '########', '########', '########', '########', '.######.', '..####..'];
const knob = (c: (s: number) => string, hi: number) =>
  picture(10, 10, (b) => {
    const has = inMask(BALL);
    emboss(b, (x, y) => has(x - 1, y - 1), { base: c(hi - 1), light: c(hi + 1), shade: c(hi - 3), line: ink(0) });
    b.rect(3, 3, 2, 1, c(7));
  });
const slot = (on: boolean) =>
  picture(24, 12, (b) => {
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 24; x++) {
        const ex = Math.min(x, 23 - x),
          ey = Math.min(y, 11 - y);
        if (ex + ey < 2) continue;
        b.px(
          x,
          y,
          ex + ey === 2 || !ex || !ey
            ? ink(0)
            : y === 10
              ? iron(4)
              : ex === 1 || y === 1
                ? iron(2)
                : on
                  ? y < 4
                    ? gold(2)
                    : gold(3)
                  : y < 4
                    ? ink(0)
                    : ink(3),
        );
      }
    if (on) for (let x = 5; x < 12; x += 2) b.px(x, 6, gold(6));
  });
const thumb = (hover: boolean) =>
  picture(12, 16, (b) => {
    const s = hover ? 1 : 0;
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 12; x++) {
        const ex = Math.min(x, 11 - x),
          ey = Math.min(y, 15 - y);
        if (ex + ey < 2) continue;
        b.px(
          x,
          y,
          ex + ey === 2 || !ex || !ey
            ? gold(0)
            : y > 12
              ? gold(2)
              : ex === 1 || y === 1
                ? x < 6
                  ? gold(7)
                  : gold(3)
                : gold(4 + s),
        );
      }
    for (const y of [4, 7, 10]) {
      b.rect(4, y, 4, 1, gold(2));
      b.rect(4, y + 1, 4, 1, gold(7));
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
/** Divider under a title: a line that ends in a lozenge. */
const flourish = () =>
  picture(48, 7, (b) => {
    for (let x = 0; x < 48; x++) {
      const e = Math.min(x, 47 - x);
      if (e > 3) {
        b.px(x, 3, gold(e > 16 ? 4 : e > 9 ? 3 : 2));
        b.px(x, 4, ink(0));
      }
    }
    b.art(
      ['...#...', '..###..', '.##+##.', '##+++##', '.##+##.', '..###..', '...#...'],
      { '#': gold(3), '+': gold(6) },
      20,
      0,
    );
  });

/** Paints everything and names it for the style sheet: `--frame-…`, `--btn-…`, `--tile-…`, `--pic-…`. */
export function installFrames(root: HTMLElement = document.documentElement): void {
  if (!picture(1, 1, () => {})) return;
  const set = (name: string, data: string) => root.style.setProperty(`--${name}`, cssUrl(data));
  set('frame-wood', WOOD());
  set('frame-plain', PLAIN());
  set('frame-parchment', PARCHMENT());
  for (const [name, [line, light, face, low, lip, deep]] of Object.entries(PLATES))
    for (const pressed of [false, true])
      set(`btn-${name}${pressed ? '-down' : ''}`, plate({ line, light, face, low, lip, deep }, pressed));
  set('frame-plank', plank(false, false));
  set('frame-plank-hover', plank(true, false));
  set('frame-plank-down', plank(true, true));
  set('frame-well', well(iron(4), iron(1)));
  set('frame-well-focus', well(gold(5), gold(3)));
  set('frame-well-bad', well(crimson(4), crimson(2)));
  set('frame-well-paper', well(bone(7), bone(2), bone(6), bone(1)));
  set('frame-banner', banner(false));
  set('frame-banner-on', banner(true));
  set('frame-focus', focus());
  set(
    'frame-ribbon-info',
    ribbon((s) => playerCss(0, s)),
  );
  set(
    'frame-ribbon-success',
    ribbon((s) => playerCss(2, Math.max(0, s - 1))),
  );
  set(
    'frame-ribbon-warning',
    ribbon((s) => playerCss(6, Math.max(0, s - 1))),
  );
  set('frame-ribbon-error', ribbon(crimson));
  for (const [name, tile] of Object.entries(TILES)) set(`tile-${name}`, tile());
  set('pic-knob', knob(iron, 5));
  set('pic-knob-on', knob(gold, 6));
  set('pic-slot', slot(false));
  set('pic-slot-on', slot(true));
  set('pic-thumb', thumb(false));
  set('pic-thumb-hover', thumb(true));
  set('pic-arrow', arrow(gold(5)));
  set('pic-flourish', flourish());
}
