import type { Planner } from './planner';
import { FACING, disturbsDice } from './sight';
import { MODELS } from './models';

/** A jetty with its boats; `yaw` points out to sea. */
export interface Harbour {
  x: number;
  z: number;
  yaw: number;
  territory: number;
  boats: { x: number; z: number; yaw: number; variant: number }[];
}

const HARBOURS_APART = 5;

/** Jetties where sand meets open water, and rocks in the sea around the land. */
export function planCoast(p: Planner): Harbour[] {
  const { land, rng } = p,
    { layout } = land,
    out: Harbour[] = [];
  const wide = layout.width / 2 - 1,
    deep = layout.depth / 2 - 1,
    any = () => ({ x: (rng() * 2 - 1) * wide, z: (rng() * 2 - 1) * deep });
  const water = (x: number, z: number, depth: number) => land.shoreAt(x, z) < -depth;

  for (let i = 0; i < 2600 && out.length < 7; i++) {
    const { x, z } = any(),
      shore = land.shoreAt(x, z),
      id = layout.territoryAt(x, z);
    if (
      shore < 0.02 ||
      shore > 0.2 ||
      id < 0 ||
      land.heightAt(x, z) > 0.34 ||
      out.some((h) => Math.hypot(h.x - x, h.z - z) < HARBOURS_APART)
    )
      continue;
    const gx = land.shoreAt(x + 0.3, z) - land.shoreAt(x - 0.3, z),
      gz = land.shoreAt(x, z + 0.3) - land.shoreAt(x, z - 0.3),
      l = Math.hypot(gx, gz) || 1,
      nx = -gx / l,
      nz = -gz / l;
    if (
      ![0.45, 0.9, 1.4, 1.9].every((d, k) => water(x + nx * d, z + nz * d, 0.15 + k * 0.2)) ||
      disturbsDice(layout, land.heightAt, x + nx * 0.6, z + nz * 0.6, 0.3, 0.5)
    )
      continue;
    const yaw = Math.atan2(nx, nz),
      side = rng() < 0.5 ? 1 : -1,
      boats: Harbour['boats'] = [];
    for (const [k, a, b] of [
      [1, 0.8, 0.34 * side],
      [1, 1.0, -0.34 * side],
      [0, 1.9, 0.75 * side],
      [0, 1.6, -1.3 * side],
    ] as const) {
      const bx = x + nx * a - nz * b,
        bz = z + nz * a + nx * b;
      if (water(bx, bz, 0.2) && !disturbsDice(layout, land.heightAt, bx, bz, 0.3, 0.75))
        boats.push({ x: bx, z: bz, yaw: k ? yaw - Math.PI / 2 : FACING + (rng() - 0.5) * 0.9, variant: k });
    }
    p.occupy(x + nx * 0.5, z + nz * 0.5, 0.8);
    boats.forEach((b) => p.occupy(b.x, b.z, 0.4));
    out.push({ x: x - nx * 0.12, z: z - nz * 0.12, yaw, territory: id, boats });
  }

  // needles stand well off the coast, skerries lie at the foot of the cliffs
  let needles = 0,
    skerries = 0;
  for (let i = 0; i < 3000 && (needles < 11 || skerries < 34); i++) {
    const { x, z } = any(),
      shore = land.shoreAt(x, z),
      needle = shore < -0.75 && shore > -2.3,
      scale = needle ? 0.8 + rng() * 0.5 : 0.6 + rng() * 0.6;
    if (needle ? needles >= 11 : !(shore < -0.1 && shore > -0.42 && land.beachAt(x, z) < 0.5) || skerries >= 34)
      continue;
    const kind = needle ? 'seaStack' : 'skerry',
      m = MODELS[kind],
      variant = needle ? Math.min(2, Math.floor(rng() * 3)) : Math.floor(rng() * 2);
    if (
      p.crowded(x, z, m.r * scale, needle ? 1.8 : 1.15) ||
      disturbsDice(layout, land.heightAt, x, z, m.r * scale, m.h * scale)
    )
      continue;
    // never in a strait: it would look like a way across
    if (needle && [0, 1, 2, 3].every((q) => !water(x + Math.cos(q * 1.57) * 1.6, z + Math.sin(q * 1.57) * 1.6, 1.2)))
      continue;
    p.put(kind, -1, { x, z }, { scale, variant, y: 0, yaw: needle ? FACING + (rng() - 0.5) : undefined });
    if (needle) needles++;
    else skerries++;
  }
  // stones on the strips of land that belong to nobody
  for (let i = 0, n = 0; i < 900 && n < 16; i++) {
    const { x, z } = any(),
      sandy = land.beachAt(x, z) > 0.5,
      kind = sandy && rng() < 0.55 ? 'palm' : 'boulder',
      scale = 0.8 + rng() * 0.4,
      r = MODELS[kind].r * scale;
    if (
      layout.territoryAt(x, z) >= 0 ||
      land.shoreAt(x, z) < 0.3 ||
      p.crowded(x, z, r) ||
      disturbsDice(layout, land.heightAt, x, z, r, MODELS[kind].h * scale)
    )
      continue;
    p.put(kind, -1, { x, z }, { scale, variant: sandy ? 0 : 2 });
    n++;
  }
  return out;
}
