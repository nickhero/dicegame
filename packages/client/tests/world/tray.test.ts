import { describe, expect, it } from 'vitest';
import { trayPlace } from '../../src/world/battle/tray';

const free = { x0: -10, x1: 10, z0: -7, z1: 7 },
  size = { w: 3, h: 1.4, head: 0.9, north: 1.1, south: 1.2 },
  corner = { w: 5, d: 4 };
const place = (a: [number, number], b: [number, number], o: Partial<typeof size> & { corner?: typeof corner } = {}) =>
  trayPlace({
    seats: [
      { x: a[0], z: a[1] },
      { x: b[0], z: b[1] },
    ],
    front: { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 },
    ...size,
    free,
    corner,
    ...o,
  });

describe('the tray of a fight', () => {
  it('hangs above both lands, and below them when there is no room above', () => {
    expect(place([0, 3], [2, 1])).toEqual({ x: 1, z: 1 - 1.1 - 1.4 });
    expect(place([-3, -5], [-1, -4]).z).toBeCloseTo(-4 + 1.2 + 0.9 + 1.4);
  });
  it('stays in the picture with its banner and out of the corner of the small map, wherever the fight is', () => {
    for (let x = -9; x <= 9; x += 1.5)
      for (let z = -6; z <= 6; z += 1)
        for (const [dx, dz] of [
          [2, 0],
          [0, 2.5],
          [-2, 6],
          [3, -9],
        ]) {
          const p = place([x, z], [x + dx, z + dz]),
            { w, h, head } = size;
          expect(p.x - w).toBeGreaterThanOrEqual(free.x0);
          expect(p.x + w).toBeLessThanOrEqual(free.x1);
          expect(p.z - h - head).toBeGreaterThanOrEqual(free.z0);
          expect(p.z + h).toBeLessThanOrEqual(free.z1);
          expect(p.x + w <= free.x1 - corner.w || p.z + h <= free.z1 - corner.d, `${x} ${z} ${dx} ${dz}`).toBe(true);
        }
  });
  it('covers neither land as long as there is room for it', () => {
    for (let z = -6; z <= 6; z += 0.5) {
      const p = place([-4, z], [-3, z + 0.5]);
      expect(p.z + size.h <= z || p.z - size.h - size.head >= z + 0.5, `at ${z}`).toBe(true);
    }
  });
  it('finds a place even in a window that is far too small', () => {
    const p = place([0, 0], [1, 1], { w: 30, h: 9 });
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
  });
});
