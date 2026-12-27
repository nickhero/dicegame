import type { Cell } from './ranks';

/** Dice that lie side by side after a throw need this much room, in edges of `DIE` and a bit. */
const PITCH = 0.95;

/** Places for `n` dice in rows of `lanes`: `u` away from the middle of the field, `v` across. */
export function field(n: number, lanes: number, pitch = PITCH): Cell[] {
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / lanes),
      wide = Math.min(lanes, n - row * lanes);
    return { u: 0.55 + row * pitch, v: ((i % lanes) - (wide - 1) / 2) * pitch };
  });
}

interface Spot {
  x: number;
  y: number;
  z: number;
}
/** When a die leaves (0 = first) and where it comes down. */
export interface Lot {
  turn: number;
  x: number;
  z: number;
}

/**
 * Deals the places of a side to its dice. The uppermost leaves first and flies farthest, the next one comes down behind
 * it: so dice that leave the same tower shortly after each other never cross.
 */
export function deal(from: readonly Spot[], places: readonly { x: number; z: number }[]): Lot[] {
  const mean = (list: readonly { x: number; z: number }[]) => ({
      x: list.reduce((s, p) => s + p.x, 0) / list.length,
      z: list.reduce((s, p) => s + p.z, 0) / list.length,
    }),
    a = mean(from),
    b = mean(places),
    dx = b.x - a.x,
    dz = b.z - a.z,
    far = [...places].sort((p, q) => (q.x - p.x) * dx + (q.z - p.z) * dz),
    out: Lot[] = [];
  from
    .map((p, i) => ({ y: p.y, i }))
    .sort((p, q) => q.y - p.y || q.i - p.i)
    .forEach(({ i }, turn) => (out[i] = { turn, x: far[turn].x, z: far[turn].z }));
  return out;
}
