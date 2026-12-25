import { describe, expect, it } from 'vitest';
import { generateMap, SeededRandom, type MapShape } from '@dicewars/shared';
import { WorldLayout } from '../../src/world/core/layout';
import { assignBiomes, BIOMES } from '../../src/world/terrain/biomes';
import { Land, landOf } from '../../src/world/terrain/land';
import { MODELS } from '../../src/world/terrain/models';
import { planLand } from '../../src/world/terrain/plan';
import { realmDistance } from '../../src/world/terrain/realm';
import { traceRims } from '../../src/world/terrain/rims';
import { disturbsDice, FREE, fromView, toView } from '../../src/world/terrain/sight';

const layoutOf = (shape: MapShape, lands: number, seed = 42, grid: 'square' | 'hex' = 'square') =>
  new WorldLayout(generateMap(lands, new SeededRandom(seed), grid, shape).territories);
const BOARDS = [
  ['rectangle 28', layoutOf('rectangle', 28)],
  ['rectangle 42 hex', layoutOf('rectangle', 42, 5, 'hex')],
  ['islands 15', layoutOf('islands', 15, 7)],
  ['ring 42', layoutOf('ring', 42, 3)],
  ['continent 28 hex', layoutOf('continent', 28, 11, 'hex')],
  ['diamond 20', layoutOf('diamond', 20, 9)],
] as const;

describe('biomes', () => {
  it('are the same for the same map and different kinds appear', () => {
    const { seats, seed } = BOARDS[0][1],
      levels = seats.map((s) => -s.z);
    const a = assignBiomes(seats, levels, seed);
    expect(assignBiomes(seats, levels, seed)).toEqual(a);
    expect(a).toHaveLength(seats.length);
    expect(new Set(a).size).toBeGreaterThanOrEqual(6);
    expect(a.every((b) => BIOMES.includes(b))).toBe(true);
  });
  it('put snow on high ground', () => {
    const { seats, seed } = BOARDS[0][1],
      levels = seats.map((s) => -s.z),
      mean = levels.reduce((x, y) => x + y, 0) / levels.length;
    const snow = levels.filter((_, i) => assignBiomes(seats, levels, seed)[i] === 'snow');
    expect(snow.length).toBeGreaterThan(0);
    expect(snow.reduce((x, y) => x + y, 0) / snow.length).toBeGreaterThan(mean);
  });
  it('cope with very small maps', () => {
    expect(assignBiomes([], [], 1)).toEqual([]);
    expect(assignBiomes([{ x: 0, z: 0, room: 1 }], [0], 1)).toHaveLength(1);
  });
});

describe.each(BOARDS)('the land of %s', (_name, layout) => {
  const land = landOf(layout),
    plan = planLand(land);

  it('is flat around every seat and lies above the water', () => {
    layout.seats.forEach((s, id) => {
      expect(land.heightAt(s.x, s.z)).toBeCloseTo(land.levels[id], 3);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2,
          x = s.x + Math.cos(a) * 0.5,
          z = s.z + Math.sin(a) * 0.5;
        if (
          layout.territoryAt(x, z) !== id ||
          layout.coastAt(x, z) < 0.2 ||
          layout.seats.some((o) => o !== s && Math.hypot(o.x - x, o.z - z) < 0.6)
        )
          continue;
        expect(Math.abs(land.heightAt(x, z) - land.levels[id])).toBeLessThan(0.03);
      }
    });
  });

  it('has ground under the dice even where the coast is close', () => {
    layout.seats.forEach((s, id) => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        expect(land.heightAt(s.x + Math.cos(a) * 0.42, s.z + Math.sin(a) * 0.42)).toBeGreaterThan(
          land.levels[id] - 0.1,
        );
      }
    });
  });

  it('keeps walkable ground out of the water and the sea open', () => {
    for (let z = -12; z < 12; z += 0.37)
      for (let x = -14; x < 14; x += 0.37) {
        if (layout.coastAt(x, z) > 0.2) expect(land.heightAt(x, z)).toBeGreaterThan(0.03);
        if (layout.coastAt(x, z) < -1.8) expect(land.heightAt(x, z)).toBeLessThan(0);
      }
  });

  it('puts nothing on the ground of the dice or in front of them', () => {
    for (const t of [...plan.things, ...plan.houses]) {
      if (t.kind === 'bridge') continue;
      const m = MODELS[t.kind],
        flat = t.kind === 'field';
      for (const s of layout.seats)
        expect(Math.hypot(t.x - s.x, t.z - s.z)).toBeGreaterThan(flat ? 0.72 : FREE - 0.001);
      if (!flat)
        expect(disturbsDice(layout, land.heightAt, t.x, t.z, m.r * t.scale, m.h * t.scale), t.kind).toBe(false);
    }
    for (const b of plan.standards)
      for (const s of layout.seats) expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeGreaterThanOrEqual(FREE);
  });

  it('puts every thing on the ground of its territory', () => {
    for (const t of [...plan.things, ...plan.houses])
      if (t.territory >= 0) expect(layout.territoryAt(t.x, t.z)).toBe(t.territory);
  });

  it('gives nearly every territory a standard', () => {
    expect(plan.standards.length).toBeGreaterThanOrEqual(layout.count * 0.8);
  });

  it('runs roads only over the two lands they join', () => {
    expect(land.roads.length).toBeGreaterThan(0);
    for (const r of land.roads) {
      expect(layout.territories[r.a].neighbors).toContain(r.b);
      for (const p of r.points) expect([r.a, r.b]).toContain(layout.territoryAt(p.x, p.z));
    }
  });

  it('closes an outline around every territory', () => {
    const rims = traceRims(layout);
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
    a = planLand(new Land(layout)),
    b = planLand(new Land(layout));
  expect(b).toEqual(a);
});

describe('realms', () => {
  // three lands side by side, two columns each, water around them
  const line = [-1, 0, 0, 1, 1, 2, 2, -1],
    ids = [...line, ...line, ...line];
  it('measure to the next foreign border only', () => {
    const d = realmDistance(ids, 8, 3, [5, 5, 3]);
    expect([...d.slice(9, 15)]).toEqual([3, 2, 1, 0, 0, 1]);
  });
  it('have no border inside when one ruler holds everything', () => {
    expect(Math.min(...realmDistance(ids, 8, 3, [1, 1, 1]))).toBeGreaterThan(100);
  });
});

it("view and ground coordinates are each other's inverse", () => {
  const { u, w } = toView(1.3, -0.4),
    p = fromView(u, w);
  expect(p.x).toBeCloseTo(1.3);
  expect(p.z).toBeCloseTo(-0.4);
});
