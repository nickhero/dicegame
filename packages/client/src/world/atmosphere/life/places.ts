import type { WorldLayout } from '../../core/layout';
import { landOf } from '../../terrain/land';

export interface Place {
  x: number;
  z: number;
}

/** The camera looks along this direction over a board: only a little turned. */
const YAW = 0.3;
const COS = Math.cos(YAW),
  SIN = Math.sin(YAW);
/** How far two islets stand apart, and how much water lies between one and the land. */
const APART = 5.5;
const OFFSHORE = 2.1;
const OPEN_SEA = 8;
const TRIES = 260;

/** In the picture `u` runs to the right and `v` towards the viewer. */
export const toView = ({ x, z }: Place): { u: number; v: number } => ({ u: x * COS - z * SIN, v: x * SIN + z * COS });
const toWorld = (u: number, v: number): Place => ({ x: u * COS + v * SIN, z: -u * SIN + v * COS });

/**
 * Places for the islets, the lighthouse first. That one stands where the picture of the board has a free corner,
 * preferably far away and to the right; the others fill the corners and the sea beyond. None hides land behind it.
 */
export function planIslets(layout: WorldLayout, random: () => number): Place[] {
  const land = landOf(layout),
    places: Place[] = [],
    seats = layout.seats.map(toView);
  const u0 = Math.min(...seats.map((p) => p.u)),
    u1 = Math.max(...seats.map((p) => p.u));
  const v0 = Math.min(...seats.map((p) => p.v)),
    v1 = Math.max(...seats.map((p) => p.v));
  const water = ({ x, z }: Place): number =>
    Math.abs(x) < layout.width / 2 && Math.abs(z) < layout.depth / 2 ? -land.shoreAt(x, z) : OPEN_SEA;

  /** `tall`: how far up the picture the islet reaches; that much sea has to lie behind it, and a little before it. */
  const free = (u: number, v: number, tall: number): boolean => {
    const at = toWorld(u, v);
    if (water(at) <= OFFSHORE) return false;
    for (let d = 0.9; d <= tall; d += 0.9)
      if (water(toWorld(u, v - d)) <= 0.35 || water(toWorld(u, v + d * 0.7)) <= 0.2) return false;
    return places.every((p) => Math.hypot(p.x - at.x, p.z - at.z) > APART);
  };
  /** Adds the best of many random places up to `reach` beyond the land. */
  const add = (tall: number, reach: number, score: (u: number, v: number) => number): void => {
    let top = -Infinity,
      found: Place | null = null;
    for (let i = 0; i < TRIES; i++) {
      const u = u0 - reach + random() * (u1 - u0 + reach * 2),
        v = v0 - reach + random() * (v1 - v0 + reach * 2);
      const value = free(u, v, tall) ? score(u, v) : -Infinity;
      if (value > top) {
        top = value;
        found = toWorld(u, v);
      }
    }
    if (found) places.push(found);
  };

  // much farther up than the farthest seat a tower this tall would leave the picture
  const top = v0 - 1,
    corner = (u: number, v: number): number => u * 0.08 - Math.max(v, top) * 0.16 - Math.max(0, top - v);
  add(3.7, 1.3, corner);
  if (!places.length) add(3.7, 4, corner);
  const mu = (u0 + u1) / 2,
    mv = (v0 + v1) / 2;
  for (let i = 0; i < 3; i++)
    add(1.9, 2, (u, v) => random() * 3 - Math.abs(Math.hypot(u - mu, (v - mv) * 1.3) - 11) * 0.2);
  for (let i = 0; i < 3; i++) add(1.9, 9, (u, v) => Math.hypot(u - mu, v - mv) * 0.12 + random());
  return places;
}
