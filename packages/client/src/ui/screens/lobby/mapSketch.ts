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

/** A land in small, drawn like the map: its shape and roughly how many tiles it has. Not the real one, that is dealt when the match starts. */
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
  const gap = Math.max(1, Math.round(w / 60)),
    whose = Int16Array.from({ length: w * height }, (_, k) => {
      const x = k % w,
        y = Math.floor(k / w);
      return land(x, y) ? realm(x, y) : -1;
    }),
    at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= height ? -1 : whose[y * w + x]);
  /** A tile stays back from its neighbours and has cut corners. */
  const tile = (x: number, y: number): boolean => {
    const id = at(x, y);
    if (id < 0) return false;
    for (let j = 0; j <= gap; j++) for (let i = 0; i <= gap; i++) if (at(x + i, y + j) !== id && (i || j)) return false;
    return at(x - 1, y) === id || at(x, y - 1) === id;
  };
  return picture(w, height, (b) => {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < w; x++) {
        if (tile(x, y)) {
          const tone = grain(at(x, y), 3, 7) > 0.5 ? 6 : 5;
          b.px(x, y, rampCss('slate', !tile(x, y - 1) ? 7 : !tile(x, y + 1) ? tone - 2 : tone));
        } else if (
          [-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((j) => i * i + j * j < 6 && at(x + i, y + j) >= 0))
        )
          b.px(x, y, rampCss('ink', 1));
      }
  });
}
