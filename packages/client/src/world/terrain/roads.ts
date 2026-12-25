import { noise2, type WorldLayout } from '../core/layout';

export interface Road {
  a: number;
  b: number;
  points: { x: number; z: number }[];
}

/**
 * Roads between the seats of neighbours. Not every pair gets one: a road is left out when going through a third
 * land is hardly longer, so the net stays readable.
 */
export function planRoads(layout: WorldLayout): Road[] {
  const { seats, territories, seed } = layout,
    dist = (a: number, b: number) => Math.hypot(seats[a].x - seats[b].x, seats[a].z - seats[b].z);
  const roads: Road[] = [];
  for (const t of territories)
    for (const b of t.neighbors) {
      const a = t.id;
      if (b <= a) continue;
      const d = dist(a, b);
      if (
        t.neighbors.some(
          (c) => c !== b && territories[b].neighbors.includes(c) && Math.max(dist(a, c), dist(b, c)) < d * 0.98,
        )
      )
        continue;
      const f = layout.front(a, b),
        points = trace(seats[a], f, seats[b], seed + a * 31 + b);
      if (
        points.every((p) => {
          const id = layout.territoryAt(p.x, p.z);
          return (id === a || id === b) && layout.coastAt(p.x, p.z) > 0.12;
        })
      )
        roads.push({ a, b, points });
    }
  return roads;
}

/** A bent line from one point through another to a third, one point every 0.1 units. */
function trace(
  a: { x: number; z: number },
  m: { x: number; z: number },
  b: { x: number; z: number },
  seed: number,
): { x: number; z: number }[] {
  // the middle of a curve that passes through m at half time
  const cx = 2 * m.x - (a.x + b.x) / 2,
    cz = 2 * m.z - (a.z + b.z) / 2;
  const n = Math.max(4, Math.ceil((Math.hypot(m.x - a.x, m.z - a.z) + Math.hypot(b.x - m.x, b.z - m.z)) * 10));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      u = 1 - t,
      sway = Math.sin(t * Math.PI) * 0.35,
      x = u * u * a.x + 2 * u * t * cx + t * t * b.x,
      z = u * u * a.z + 2 * u * t * cz + t * t * b.z;
    return {
      x: x + (noise2(x * 1.3, z * 1.3, seed) - 0.5) * sway,
      z: z + (noise2(x * 1.3 + 50, z * 1.3, seed) - 0.5) * sway,
    };
  });
}
