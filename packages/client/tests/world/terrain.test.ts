import { describe, expect, it } from 'vitest';
import { generateMap, SeededRandom, type MapShape } from '@dicewars/shared';
import { WorldLayout } from '../../src/world/core/layout';
import { tileSeats } from '../../src/world/flat/tileShape';
import { planGroves } from '../../src/world/terrain/groves';
import { Land, landOf } from '../../src/world/terrain/land';
import { MODELS } from '../../src/world/terrain/models';
import { traceRims } from '../../src/world/terrain/rims';
import { disturbsDice, FREE } from '../../src/world/terrain/sight';

const layoutOf = (shape: MapShape, lands: number, seed = 42, grid: 'square' | 'hex' = 'square') =>
  new WorldLayout(generateMap(lands, new SeededRandom(seed), grid, shape).territories, 1, tileSeats);
const BOARDS = [
  ['rectangle 28', layoutOf('rectangle', 28)],
  ['rectangle 42 hex', layoutOf('rectangle', 42, 5, 'hex')],
  ['islands 15', layoutOf('islands', 15, 7)],
  ['ring 42', layoutOf('ring', 42, 3)],
  ['diamond 20', layoutOf('diamond', 20, 9)],
] as const;

describe.each(BOARDS)('the land of %s', (_name, layout) => {
  const land = landOf(layout),
    plants = planGroves(land);

  it('is a table under every tower', () => {
    layout.seats.forEach((s, id) => {
      expect(land.heightAt(s.x, s.z)).toBeCloseTo(land.levels[id], 3);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2,
          x = s.x + Math.cos(a) * 0.3,
          z = s.z + Math.sin(a) * 0.3;
        if (Math.min(layout.borderAt(x, z), layout.coastAt(x, z)) > 0.4)
          expect(land.heightAt(x, z)).toBeCloseTo(land.levels[id], 2);
      }
    });
  });

  it('is cut by low ground wherever two lands meet', () => {
    for (let z = -12; z < 12; z += 0.23)
      for (let x = -14; x < 14; x += 0.23)
        if (layout.territoryAt(x, z) >= 0 && layout.borderAt(x, z) < 0.04 && layout.coastAt(x, z) > 0.5)
          expect(land.heightAt(x, z)).toBeLessThan(0.45);
  });

  it('keeps land above the water and the sea open', () => {
    for (let z = -12; z < 12; z += 0.37)
      for (let x = -14; x < 14; x += 0.37) {
        if (layout.coastAt(x, z) > 0.2) expect(land.heightAt(x, z)).toBeGreaterThan(0.03);
        if (layout.coastAt(x, z) < -1.8) expect(land.heightAt(x, z)).toBeLessThan(0);
      }
  });

  it('carries at most one small grove, beside the dice and never before them', () => {
    const count = new Uint8Array(layout.count);
    for (const p of plants) {
      const m = MODELS[p.kind],
        k = p.scale as number;
      count[p.territory!]++;
      expect(layout.territoryAt(p.x, p.z)).toBe(p.territory);
      expect(p.y).toBeCloseTo(land.levels[p.territory!], 1);
      for (const s of layout.seats) expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThan(FREE - 0.3);
      expect(disturbsDice(layout, land.heightAt, p.x, p.z, m.r * k, m.h * k), p.kind).toBe(false);
    }
    expect(Math.max(...count)).toBeLessThanOrEqual(4);
    expect(plants.length).toBeGreaterThan(5);
  });

  it('closes an outline around every tile', () => {
    const rims = traceRims(layout, land.mask);
    layout.seats.forEach((_, id) => expect(rims.some((r) => r.territory === id)).toBe(true));
    for (const { points } of rims) {
      const a = points[0],
        b = points[points.length - 1];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.5);
    }
  });
});

it('the same map gives the same land', () => {
  const layout = layoutOf('rectangle', 28),
    a = new Land(layout),
    b = new Land(layout);
  expect(b.heights).toEqual(a.heights);
  expect(planGroves(b)).toEqual(planGroves(a));
});
