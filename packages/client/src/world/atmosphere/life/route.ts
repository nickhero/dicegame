export interface Sailor {
  x: number;
  z: number;
  /** Angle of `dx = cos, dz = sin`. */ heading: number;
}

/** How close to the coast a ship may come, in units. */
export const KEEP_OFF = 1.1;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The heading a ship wants at a point: along the coast at a distance of `off`, clockwise or not (`side` 1 or -1);
 * with `leave` it turns away from the land. Far from any land it steers for the middle of the map.
 */
export function course(
  at: Sailor,
  shoreAt: (x: number, z: number) => number,
  off: number,
  side: 1 | -1,
  leave: boolean,
): number {
  const e = 0.6,
    here = shoreAt(at.x, at.z);
  let gx = shoreAt(at.x + e, at.z) - shoreAt(at.x - e, at.z),
    gz = shoreAt(at.x, at.z + e) - shoreAt(at.x, at.z - e);
  let l = Math.hypot(gx, gz);
  if (l < 0.05) {
    gx = at.x;
    gz = at.z;
    l = Math.hypot(gx, gz) || 1;
  }
  gx /= l;
  gz /= l;
  // too near: out; too far: in; in between along the coast
  const pull = leave && here > KEEP_OFF ? 1 : Math.max(-1, Math.min(1, (off - here) * 0.55)),
    run = Math.sqrt(1 - pull * pull) + 0.15;
  return Math.atan2(gz * pull + gx * side * run, gx * pull - gz * side * run);
}

/** Moves a ship by one step, turning no faster than a ship can; near the rocks it turns harder. */
export function sail(at: Sailor, want: number, speed: number, dt: number, shore: number): void {
  const most = (shore < KEEP_OFF * 1.4 ? 3 : 0.7) * dt,
    turn = wrap(want - at.heading);
  at.heading = wrap(at.heading + Math.max(-most, Math.min(most, turn)));
  const go = speed * dt * (shore < KEEP_OFF ? 0.5 : 1);
  at.x += Math.cos(at.heading) * go;
  at.z += Math.sin(at.heading) * go;
}
