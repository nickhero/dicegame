import { noise2, type WorldLayout } from '../core/layout';
import type { Biome } from './biomes';
import { rngOf } from './random';
import { toView } from './sight';

export interface Pool {
  x: number;
  z: number;
  r: number;
  territory: number;
}
/** Water (or lava) running from a pool over the edge of the land. */
export interface Stream {
  territory: number;
  points: { x: number; z: number }[];
  /** where a road goes over it */ bridge: { x: number; z: number; yaw: number } | null;
}

const POND_CHANCE: Record<Biome, number> = {
  meadow: 0.4,
  oakwood: 0.35,
  autumn: 0.3,
  snow: 0.6,
  heath: 0.25,
  desert: 0.5,
  marsh: 1,
  cherry: 0.6,
  volcano: 1,
};
/** Half the width of a stream. */
export const STREAM = 0.12;
const LONGEST = 3.6;

export interface Ground {
  layout: WorldLayout;
  biomes: readonly Biome[];
  roadAt(x: number, z: number): number;
  shoreAt(x: number, z: number): number;
}

/** At most one pool per territory, as large as the free ground allows. */
export function planPools({ layout, biomes, roadAt }: Ground): Pool[] {
  const rng = rngOf(layout.seed + 7),
    out: Pool[] = [];
  layout.seats.forEach((s, id) => {
    if (rng() > POND_CHANCE[biomes[id]]) return;
    let best: Pool | null = null;
    for (let i = 0; i < 60; i++) {
      const a = rng() * 6.283,
        d = 1 + rng() * 1.6,
        x = s.x + Math.cos(a) * d,
        z = s.z + Math.sin(a) * d;
      if (layout.territoryAt(x, z) !== id) continue;
      const free = Math.min(
        layout.borderAt(x, z) - 0.2,
        layout.coastAt(x, z) - 0.3,
        roadAt(x, z) - 0.12,
        ...layout.seats.map((o) => Math.hypot(x - o.x, z - o.z) - 0.86),
      );
      const r = Math.min(0.62, free);
      if (r > 0.24 && r > (best?.r ?? 0)) best = { x, z, r, territory: id };
    }
    if (best) out.push(best);
  });
  return out;
}

/** From a pool the shortest free way to the sea, if there is one. It prefers the coast that looks at the viewer: there it becomes a waterfall. */
export function planStreams(ground: Ground, pools: readonly Pool[]): Stream[] {
  const { layout } = ground,
    out: Stream[] = [];
  for (const p of pools) {
    let best: Stream | null = null,
      least = Infinity;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283,
        way = walk(ground, p, Math.cos(a), Math.sin(a), layout.seed + i);
      if (!way) continue;
      const cost = way.points.length * 0.1 - toView(Math.cos(a), Math.sin(a)).w * 1.6;
      if (cost < least) {
        least = cost;
        best = way;
      }
    }
    if (best) out.push(best);
  }
  return out;
}

function walk({ layout, roadAt, shoreAt }: Ground, p: Pool, dx: number, dz: number, seed: number): Stream | null {
  const points: Stream['points'] = [];
  let bridge: Stream['bridge'] = null,
    crossings = 0,
    over = false;
  for (let t = p.r * 0.5; t < LONGEST; t += 0.06) {
    const bend = (noise2(t * 1.4, seed * 0.37, 3) - 0.5) * 0.9 * Math.min(1, t),
      x = p.x + dx * t - dz * bend,
      z = p.z + dz * t + dx * bend,
      id = layout.territoryAt(x, z);
    if (id >= 0 && (id !== p.territory || layout.borderAt(x, z) < 0.28)) return null;
    if (layout.seats.some((s) => Math.hypot(x - s.x, z - s.z) < 0.92)) return null;
    const road = roadAt(x, z);
    if (road < 0.06 && !over) {
      over = true;
      if (++crossings > 1) return null;
      bridge = { x, z, yaw: Math.atan2(dx, dz) };
    } else if (road > 0.2) over = false;
    points.push({ x, z });
    if (shoreAt(x, z) < -0.12) return { territory: p.territory, points, bridge };
  }
  return null;
}
