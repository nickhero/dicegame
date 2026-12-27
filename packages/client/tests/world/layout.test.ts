import { describe, expect, it } from 'vitest';
import { generateMap, SeededRandom, type MapShape } from '@dicewars/shared';
import { TEXELS, WorldLayout } from '../../src/world/core/layout';
import { GAP, tileMask, tileSeats } from '../../src/world/flat/tileShape';
import { cutFor } from '../../src/world/flat/tokenArt';

const make = (shape: MapShape, lands: number, seed: number, grid: 'square' | 'hex', stretch = 1) =>
  new WorldLayout(generateMap(lands, new SeededRandom(seed), grid, shape).territories, stretch, tileSeats);
const BOARDS = [
  ['rectangle 42', make('rectangle', 42, 42, 'square')],
  ['rectangle 35 hex, wide', make('rectangle', 35, 7, 'hex', 1.2)],
  ['diamond 20', make('diamond', 20, 9, 'square')],
  ['ring 28 hex', make('ring', 28, 3, 'hex')],
  ['continent 42', make('continent', 42, 11, 'square')],
  ['islands 15', make('islands', 15, 7, 'square', 1.2)],
  // neighbours at the ends of a long passage, and a land of a single cell
  ['rectangle 42 with a passage', make('rectangle', 42, 11, 'square', 1.2)],
  ['islands 42 hex', make('islands', 42, 13, 'hex', 1.2)],
] as const;
/** Pairs of values that lie side by side, with how often they do. */
const contacts = (ids: ArrayLike<number>, cols: number) => {
  const near = new Map<string, number>();
  for (let k = 0; k < ids.length - cols; k++)
    for (const [a, b] of [
      [ids[k], (k + 1) % cols ? ids[k + 1] : -1],
      [ids[k], ids[k + cols]],
    ])
      if (a >= 0 && b >= 0 && a !== b) {
        const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
        near.set(key, (near.get(key) ?? 0) + 1);
      }
  return near;
};
/** The connected parts of what `is` says, largest first. */
const parts = (n: number, cols: number, is: (k: number) => boolean): number[] => {
  const seen = new Uint8Array(n),
    sizes: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || !is(s)) continue;
    const open = [s];
    seen[s] = 1;
    let size = 0;
    while (open.length) {
      const k = open.pop()!;
      size++;
      for (const m of [k % cols ? k - 1 : -1, (k + 1) % cols ? k + 1 : -1, k - cols, k + cols])
        if (m >= 0 && m < n && !seen[m] && is(m)) {
          seen[m] = 1;
          open.push(m);
        }
    }
    sizes.push(size);
  }
  return sizes.sort((a, b) => b - a);
};

describe.each(BOARDS)('the lands of %s', (_name, layout) => {
  const { ids, cols, territories } = layout,
    mask = tileMask(layout);

  it('touch exactly their neighbours in the rules', () => {
    const near = contacts(ids, cols),
      real = new Set(territories.flatMap((t) => t.neighbors.map((n) => `${Math.min(t.id, n)}-${Math.max(t.id, n)}`)));
    expect([...real].filter((k) => (near.get(k) ?? 0) < 3)).toEqual([]);
    // where four lands meet, a few texels of strangers may touch
    expect([...near].filter(([k, n]) => !real.has(k) && n >= 8)).toEqual([]);
  });

  it('are each in one piece', () => {
    for (const t of territories) expect(parts(ids.length, cols, (k) => ids[k] === t.id)).toHaveLength(1);
  });

  it('are of similar size: none is squeezed away and none swallows the map', () => {
    const size = new Float32Array(territories.length);
    ids.forEach((id) => id >= 0 && size[id]++);
    const mean = size.reduce((a, b) => a + b) / size.length;
    expect(Math.min(...size)).toBeGreaterThan(mean * 0.25);
    expect(Math.max(...size)).toBeLessThan(mean * 2.6);
  });

  it('are tiles of their own with a channel between them', () => {
    const tile = Int16Array.from(ids, (id, k) => (mask[k] > 127 ? id : -1));
    expect(contacts(tile, cols).size).toBe(0);
    for (const t of territories) {
      const all = parts(tile.length, cols, (k) => tile[k] === t.id);
      expect(all.length, `land ${t.id}`).toBeGreaterThan(0);
      expect(all[0] / all.reduce((a, b) => a + b)).toBeGreaterThan(0.95);
      expect(all.filter((n) => n > 12)).toHaveLength(1);
    }
  });

  it('have their dice on the tile, with room around them', () => {
    layout.seats.forEach((s, id) => {
      expect(layout.territoryAt(s.x, s.z)).toBe(id);
      const k = Math.floor((s.z + layout.depth / 2) * TEXELS) * cols + Math.floor((s.x + layout.width / 2) * TEXELS);
      expect(mask[k]).toBeGreaterThan(127);
      expect(s.room).toBeGreaterThan(GAP);
    });
  });
});

it('an attack crosses the border itself, straight from one land into the other', () => {
  for (const [, layout] of BOARDS)
    for (const t of layout.territories)
      for (const n of t.neighbors) {
        const { x, z, nx, nz } = layout.crossing(t.id, n);
        expect(layout.borderAt(x, z)).toBeLessThan(0.2);
        expect(Math.hypot(nx, nz)).toBeCloseTo(1);
        expect(layout.territoryAt(x - nx * 0.2, z - nz * 0.2), `${t.id} to ${n}`).toBe(t.id);
        expect(layout.territoryAt(x + nx * 0.2, z + nz * 0.2), `${t.id} to ${n}`).toBe(n);
      }
});

it('the same map is always drawn the same', () => {
  const a = make('continent', 28, 5, 'square'),
    b = make('continent', 28, 5, 'square');
  expect(a.ids).toEqual(b.ids);
  expect(a.seats).toEqual(b.seats);
});

it('a wide window makes the map wider, not deeper', () => {
  const span = (l: WorldLayout) => {
    let [x0, x1, z0, z1] = [1e9, 0, 1e9, 0];
    l.ids.forEach((id, k) => {
      if (id < 0) return;
      x0 = Math.min(x0, k % l.cols);
      x1 = Math.max(x1, k % l.cols);
      z0 = Math.min(z0, Math.floor(k / l.cols));
      z1 = Math.max(z1, Math.floor(k / l.cols));
    });
    return { w: x1 - x0, h: z1 - z0 };
  };
  const a = span(make('rectangle', 28, 5, 'square')),
    b = span(make('rectangle', 28, 5, 'square', 1.2));
  expect(b.w / a.w).toBeGreaterThan(1.1);
  expect(Math.abs(b.h / a.h - 1)).toBeLessThan(0.08);
});

it('dice on the map keep whole pixels and grow with the window', () => {
  const all = [10, 16, 22, 28, 34, 44, 62, 90].map(cutFor),
    wide = all.map((c) => c.size * c.zoom);
  expect(all.every((c) => Number.isInteger(c.size) && Number.isInteger(c.zoom))).toBe(true);
  expect(wide).toEqual([...wide].sort((a, b) => a - b));
  expect(wide[0]).toBeGreaterThanOrEqual(11);
});
