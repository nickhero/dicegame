import { describe, expect, it } from 'vitest';
import { SeededRandom, generateMap, type MapShape } from '@dicewars/shared';
import { WorldLayout } from '../../src/world/core/layout';
import { Coast } from '../../src/world/atmosphere/sea/coast';
import { swell } from '../../src/world/atmosphere/sea/swell';
import { course, sail, type Sailor } from '../../src/world/atmosphere/life/route';

describe('swell', () => {
  it('stays within one unit up and down and really moves', () => {
    let low = 9,
      high = -9;
    for (let i = 0; i < 4000; i++) {
      const h = swell(i * 0.37, i * 0.91, i * 0.13);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    expect(low).toBeGreaterThanOrEqual(-1);
    expect(high).toBeLessThanOrEqual(1);
    expect(high - low).toBeGreaterThan(1.2);
  });

  it('is calm from one picture to the next', () => {
    for (let t = 0; t < 60; t += 0.7) expect(Math.abs(swell(3, 5, t + 1 / 60) - swell(3, 5, t))).toBeLessThan(0.02);
  });
});

const layoutOf = (shape: MapShape, seed: number) =>
  new WorldLayout(generateMap(28, new SeededRandom(seed), 'square', shape).territories);

describe('Coast', () => {
  it('is negative on land, grows out to sea, and knows islets', () => {
    const layout = layoutOf('rectangle', 42),
      coast = new Coast(layout, [{ x: 15, z: -12, radius: 1 }]);
    for (const s of layout.seats) expect(coast.at(s.x, s.z)).toBeLessThan(0);
    expect(coast.at(15, -12)).toBeLessThan(0);
    expect(coast.at(-19, 17)).toBeGreaterThan(3);
    expect(coast.at(500, 500)).toBe(8);
  });

  it('is open water without a board, except around its shores', () => {
    const coast = new Coast(null, [{ x: 2, z: 0, radius: 1.5 }]);
    expect(coast.at(20, 20)).toBe(8);
    expect(coast.at(5, 0)).toBeCloseTo(1.5);
  });
});

describe('ships', () => {
  for (const shape of ['rectangle', 'diamond', 'ring', 'continent', 'islands'] as const) {
    it(`never run aground: ${shape}`, () => {
      const coast = new Coast(layoutOf(shape, 42), []),
        at = (x: number, z: number) => coast.at(x, z),
        step = 1 / 12;
      for (const side of [1, -1] as const)
        for (const angle of [0.3, 2.2, 4.4]) {
          const ship: Sailor = { x: Math.cos(angle) * 21, z: Math.sin(angle) * 17, heading: angle + Math.PI };
          let nearest = 9;
          for (let t = 0; t < 90; t += step) {
            sail(ship, course(ship, at, 3.4, side, t > 60), 0.75, step, at(ship.x, ship.z));
            nearest = Math.min(nearest, at(ship.x, ship.z));
          }
          expect(nearest).toBeGreaterThan(0.3);
          expect(Math.hypot(ship.x, ship.z)).toBeGreaterThan(15);
        }
    }, 20000);
  }
});
