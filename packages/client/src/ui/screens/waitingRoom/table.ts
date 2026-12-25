import { playerCss, rampCss } from '../../../world/core/ramps';
import { grain, picture, type Mask } from '../../kit/paint';

const wood = (s: number) => rampCss('wood', Math.max(0, Math.min(7, s))),
  gold = (s: number) => rampCss('gold', s),
  iron = (s: number) => rampCss('iron', s),
  bone = (s: number) => rampCss('bone', s),
  ember = (s: number) => rampCss('ember', s);

const CANDLE: Mask = [
  '....o....',
  '...oyo...',
  '...yWy...',
  '...oyo...',
  '....k....',
  '...bbb...',
  '...bBb...',
  '..bbBb...',
  '...bBbb..',
  '...bBb...',
  '...bBb...',
  '..gGGGg..',
  '.gGGGGGg.',
  '..ggggg..',
];
const COINS: Mask = ['..kkkk....', '.kGGGgk...', '.kGYGgkkk.', '.kggggkGGk', '.kGGGgkYgk', '.kggggkggk', '..kkkkkkk.'];
const DIE: Mask = [
  '.kkkkkkkk.',
  'kLLLLLLLbk',
  'kLkkLLkkbk',
  'kLkkLLkkbk',
  'kLLLLLLLbk',
  'kLLLLLLLbk',
  'kLkkLLkkbk',
  'kLkkLLkkbk',
  'kbbbbbbbdk',
  '.kkkkkkkk.',
];
const DAGGER: Mask = [
  '......................kk',
  '...kk................kGk',
  'kkkkGkkkkkkkkkkkkkkkkkgk',
  'kSSkGkWWWWWWWWWWWWWWWk..',
  'kssKgkSSSSSSSSSSSSSk....',
  'kkkkGkkkkkkkkkkkkkk.....',
  '...kk...................',
];

/** The table of the war council from above, lit by its candles. Painted for exactly this size. */
export function tablePicture(w: number, h: number): string {
  const lip = 9,
    top = h - lip,
    r = Math.min(26, Math.floor(top / 3));
  const candles: [number, number][] = [
    [Math.round(w * 0.055), Math.round(top * 0.5)],
    [Math.round(w * 0.945), Math.round(top * 0.5)],
  ];
  /** How far the rounded edge steps in at a row. */
  const inset = (y: number, height: number): number => {
    const d = y < r ? r - y - 0.5 : y >= height - r ? y - (height - r) + 0.5 : 0;
    return d <= 0 ? 0 : Math.round(r - Math.sqrt(Math.max(0, r * r - d * d)));
  };
  return picture(w, h, (b) => {
    for (let y = 0; y < h; y++) {
      const i = inset(Math.max(0, y - lip), top);
      b.rect(i, y, w - 2 * i, 1, y > h - 3 ? wood(0) : (y - lip) % 3 ? wood(1) : wood(2));
    }
    for (let y = 0; y < top; y++) {
      const i = inset(y, top),
        edge = Math.min(y, top - 1 - y),
        row = Math.floor(y / 13),
        seam = y % 13 === 12;
      for (let x = i; x < w - i; x++) {
        const side = Math.min(x - i, w - i - 1 - x),
          rim = Math.min(edge, side + (i ? 1 : 0));
        if (rim === 0) {
          b.px(x, y, wood(0));
          continue;
        }
        if (rim < 6) {
          b.px(
            x,
            y,
            rim === 1
              ? y < top / 2
                ? wood(6)
                : wood(3)
              : rim === 5
                ? wood(1)
                : rim === 3
                  ? gold(y < top / 2 ? 4 : 3)
                  : wood(3),
          );
          continue;
        }
        // light falls off in rings, broken up at their edges
        const near = Math.min(...candles.map(([cx, cy]) => Math.hypot(x - cx, (y - cy) * 1.15))) + grain(x, y, 3) * 9,
          glow = near < 26 ? 2 : near < 58 ? 1 : 0;
        const joint = (x + row * 57) % 96 === 0,
          g = grain((x + row * 31) >> 3, y, 5),
          base = seam || joint ? 1 : y % 13 === 0 ? 4 : g > 0.84 ? 4 : g < 0.2 ? 2 : 3;
        b.px(x, y, wood(base + glow));
      }
    }
    const k = '#1e1424',
      palette = {
        k,
        o: ember(4),
        y: ember(6),
        W: '#fffbd0',
        b: bone(4),
        B: bone(6),
        g: gold(3),
        G: gold(5),
        Y: gold(7),
        L: playerCss(1, 4),
        d: playerCss(1, 2),
        S: iron(5),
        s: iron(3),
        K: iron(2),
      };
    for (const [x, y] of candles) b.art(CANDLE, palette, x - 4, y - 8);
    const put = (rows: Mask, x: number, y: number, p: Record<string, string>) => {
      for (const row of [y + rows.length - 1]) b.rect(x + 1, row, rows[0].length - 1, 1, wood(1));
      b.art(rows, p, x, y);
    };
    if (w > 330) {
      put(COINS, Math.round(w * 0.2), Math.round(top * 0.75), palette);
      put(DAGGER, Math.round(w * 0.74), Math.round(top * 0.16), { ...palette, W: iron(7) });
      put(DIE, Math.round(w * 0.79), Math.round(top * 0.76), { ...palette, b: playerCss(1, 3) });
      put(DIE, Math.round(w * 0.79) + 13, Math.round(top * 0.76) - 5, {
        ...palette,
        L: playerCss(0, 4),
        b: playerCss(0, 3),
        d: playerCss(0, 2),
      });
    }
  });
}
