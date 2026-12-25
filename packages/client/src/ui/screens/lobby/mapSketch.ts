import { getShapeMask, type MapShape } from '@dicewars/shared';
import { rampCss } from '../../../world/core/ramps';
import { h } from '../../kit';
import { cssUrl, grain, picture } from '../../kit/paint';

const SHAPES: readonly string[] = ['rectangle', 'diamond', 'ring', 'continent', 'islands'];
export const SHAPE_NAMES: Record<string, string> = {
  rectangle: 'Rectangle',
  diamond: 'Diamond',
  ring: 'Ring',
  continent: 'Continent',
  islands: 'Islands',
};
const cache = new Map<string, string>();
const bone = (s: number) => rampCss('bone', s),
  wood = (s: number) => rampCss('wood', s);

/** What a cartographer drew after hearing of the land: its shape and roughly how many realms it has. Not the real map, that one is dealt when the match starts. */
export function mapSketch(o: {
  shape: string;
  lands: number;
  w: number;
  h: number;
  salt?: number;
  class?: string;
}): HTMLElement {
  const key = [o.shape, o.lands, o.w, o.h, o.salt].join();
  if (!cache.has(key)) cache.set(key, draw(o));
  return h('i', {
    class: `dw-sketch ${o.class ?? ''}`,
    'aria-hidden': 'true',
    style: {
      display: 'block',
      width: `calc(var(--px) * ${o.w})`,
      height: `calc(var(--px) * ${o.h})`,
      background: `${cssUrl(cache.get(key)!)} 0 0 / 100% 100%`,
      imageRendering: 'pixelated',
    },
  });
}

function draw({
  shape,
  lands,
  w,
  h: height,
  salt = 0,
}: {
  shape: string;
  lands: number;
  w: number;
  h: number;
  salt?: number;
}): string {
  const cols = 24,
    rows = 16,
    mask = getShapeMask((SHAPES.includes(shape) ? shape : 'rectangle') as MapShape, cols, rows),
    margin = 0.09,
    cell = Math.max(4, w / 14);
  const wob = (x: number, y: number, s: number) => {
    // smooth noise: the coast is drawn by hand
    const gx = Math.floor(x / cell),
      gy = Math.floor(y / cell),
      fx = x / cell - gx,
      fy = y / cell - gy,
      n = (a: number, b: number) => grain(gx + a, gy + b, s);
    return (n(0, 0) * (1 - fx) + n(1, 0) * fx) * (1 - fy) + (n(0, 1) * (1 - fx) + n(1, 1) * fx) * fy - 0.5;
  };
  const land = (x: number, y: number): boolean => {
    const u = (x + 0.5) / w + wob(x, y, 61 + salt) * 0.1,
      v = (y + 0.5) / height + wob(x, y, 71 + salt) * 0.14,
      c = Math.floor(((u - margin) / (1 - 2 * margin)) * cols),
      r = Math.floor(((v - margin) / (1 - 2 * margin)) * rows);
    return !!mask[r]?.[c];
  };
  const seeds: [number, number][] = [];
  for (let i = 0; seeds.length < lands && i < 4000; i++) {
    const x = Math.floor(grain(i, 1, 81 + salt) * w),
      y = Math.floor(grain(i, 2, 91 + salt) * height);
    if (
      land(x, y) &&
      seeds.every(([a, b]) => Math.hypot(a - x, (b - y) * 1.2) > Math.sqrt((w * height * 0.42) / lands))
    )
      seeds.push([x, y]);
  }
  const realm = (x: number, y: number): number => {
    let best = 0,
      d = Infinity;
    seeds.forEach(([a, b], i) => {
      const e = (a - x) ** 2 + (b - y) ** 2 * 1.3;
      if (e < d) {
        d = e;
        best = i;
      }
    });
    return best;
  };
  return picture(w, height, (b) => {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < w; x++) {
        const here = land(x, y),
          near = land(x - 1, y) || land(x + 1, y) || land(x, y - 1) || land(x, y + 1);
        if (here) {
          const coast = !land(x - 1, y) || !land(x + 1, y) || !land(x, y - 1) || !land(x, y + 1),
            mine = realm(x, y),
            border = realm(x + 1, y) !== mine || realm(x, y + 1) !== mine;
          b.px(
            x,
            y,
            coast
              ? wood(1)
              : border
                ? (x + y) % 3
                  ? wood(4)
                  : wood(6)
                : grain(mine, 3, 7) > 0.66
                  ? rampCss('sand', 5)
                  : grain(mine, 3, 7) > 0.33
                    ? rampCss('meadow', 6)
                    : rampCss('sand', 4),
          );
        } else if (near) b.px(x, y, bone(2));
        else if (y % 5 === 2 && (x + (y % 10) * 2) % 11 < 3 && grain(x >> 2, y, 13) > 0.35)
          b.px(x, y, rampCss('water', 5));
      }
    // hills and towers where a realm has room for them
    seeds.forEach(([x, y], i) => {
      if (i % 3 || !land(x - 2, y) || !land(x + 2, y) || !land(x, y + 2)) return;
      b.art(i % 2 ? ['..#..', '.###.', '##.##'] : ['#.#', '###', '#.#'], { '#': wood(2) }, x - (i % 2 ? 2 : 1), y - 1);
    });
  });
}
