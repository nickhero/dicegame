import { describe, expect, it } from 'vitest';
import { SeededRandom, generateMap, type MapShape } from '@dicewars/shared';
import { WorldLayout } from '../../src/world/core/layout';
import { landOf } from '../../src/world/terrain/land';
import { planIslets, toView } from '../../src/world/atmosphere/life/places';

const cases: [MapShape, number][] = [
  ['rectangle', 15],
  ['rectangle', 42],
  ['diamond', 28],
  ['ring', 28],
  ['continent', 42],
  ['islands', 28],
];

describe('planIslets', () => {
  for (const [shape, lands] of cases) {
    it(`finds free water around ${shape} with ${lands} lands`, () => {
      const layout = new WorldLayout(generateMap(lands, new SeededRandom(42), 'square', shape).territories),
        land = landOf(layout);
      const plan = () => {
        const rng = new SeededRandom(5);
        return planIslets(layout, () => rng.next());
      };
      const places = plan();
      expect(places.length).toBeGreaterThanOrEqual(4);
      expect(places.length).toBeLessThanOrEqual(7);
      expect(plan()).toEqual(places);
      places.forEach((p, i) => {
        if (Math.abs(p.x) < layout.width / 2 && Math.abs(p.z) < layout.depth / 2)
          expect(land.shoreAt(p.x, p.z)).toBeLessThan(-2);
        for (const o of places.slice(i + 1)) expect(Math.hypot(o.x - p.x, o.z - p.z)).toBeGreaterThan(5);
      });
    });
  }

  it('keeps the lighthouse close to the picture of the board', () => {
    for (const [shape, lands] of cases) {
      const layout = new WorldLayout(generateMap(lands, new SeededRandom(7), 'square', shape).territories),
        rng = new SeededRandom(3);
      const house = toView(planIslets(layout, () => rng.next())[0]),
        seats = layout.seats.map(toView);
      expect(house.u).toBeLessThan(Math.max(...seats.map((p) => p.u)) + 4.01);
      expect(house.v).toBeGreaterThan(Math.min(...seats.map((p) => p.v)) - 4.01);
    }
  });
});
