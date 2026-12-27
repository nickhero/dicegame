import type { Seat, WorldLayout } from '../core/layout';
import { TEXELS } from '../core/layout';

/** Half of the channel between two lands, and how far a land stays back from the water, in units. */
export const GAP = 0.22;
export const SHORE = 0.12;
/** Small lands give up less of their ground: at most this part of the way from the border to their heart. */
const SHARE = 0.36;
/** Corners are rounded by blurring this far, in texels. */
const BLUR = [3, 2, 2];
/** A land reaches at least this near to every border it has, in units. */
const REACH = 0.55;
/** In texels: half the width of an arm, how far it stays back from the border, and from what half width on a tile needs none. */
const ARM = 4,
  AIR = 2.2,
  FIRM = 3;
/** Ground farther than this from the tile gets an arm, if there is room for one. */
const BARE = 0.7;

/** Running mean along one direction. */
function mean(from: Float32Array, to: Float32Array, start: number, step: number, n: number, r: number): void {
  const at = (q: number) => from[start + (q < 0 ? 0 : q >= n ? n - 1 : q) * step];
  let sum = 0;
  for (let q = -r; q <= r; q++) sum += at(q);
  for (let q = 0; q < n; q++) {
    to[start + q * step] = sum / (2 * r + 1);
    sum += at(q + r + 1) - at(q - r);
  }
}

/** The lands as tiles of a game: per texel 0..255, a tile lies where it is above 127. Whose tile it is, the layout knows. */
export function tileMask(layout: WorldLayout): Uint8Array {
  const { cols, rows, ids, border, coast } = layout;
  const gap = gaps(layout),
    a = Float32Array.from(ids, (id, k) => (id >= 0 && border[k] > gap[id] && coast[k] > SHORE ? 1 : 0)),
    b = new Float32Array(a.length);
  for (const r of BLUR) {
    for (let j = 0; j < rows; j++) mean(a, b, j * cols, 1, cols, r);
    for (let i = 0; i < cols; i++) mean(b, a, i, cols, rows, r);
  }
  const mask = Uint8Array.from(a, (v, k) => (ids[k] < 0 ? Math.min(127, v * 255) : v * 255));
  join(layout, mask);
  trim(layout, mask);
  return mask;
}
/** Takes off single texels that stick out of an edge and fills single notches. Nothing that holds a tile together is taken. */
function trim({ ids, cols, border }: WorldLayout, mask: Uint8Array): void {
  const ring = [1, cols + 1, cols, cols - 1, -1, -cols - 1, -cols, -cols + 1];
  for (let round = 0; round < 2; round++)
    ids.forEach((id, k) => {
      if (id < 0) return;
      const own = ring.map((d) => ids[k + d] === id && mask[k + d] > 127),
        n = own.filter(Boolean).length;
      if (mask[k] < 128) {
        if (n > 4 && border[k] > AIR / TEXELS) mask[k] = 150;
      } else if (n < 4 && own.filter((o, i) => o && !own[(i + 1) & 7]).length < 2) mask[k] = 100;
    });
}
/** How far every land stays back from its neighbours. */
function gaps({ count, ids, border, coast }: WorldLayout): Float32Array {
  const room = new Float32Array(count);
  ids.forEach((id, k) => {
    if (id >= 0) room[id] = Math.max(room[id], Math.min(border[k], coast[k] + 0.3));
  });
  return room.map((r) => Math.min(GAP, r * SHARE));
}

/**
 * Drawing the borders apart must not tear a land or hide that it has a neighbour: where a land is only a strip, it
 * keeps a narrow arm along the middle of the strip. Crumbs that nothing depends on go.
 */
function join(layout: WorldLayout, mask: Uint8Array): void {
  const { cols, ids, border, territories } = layout,
    texels: number[][] = territories.map(() => []);
  ids.forEach((id, k) => {
    if (id >= 0) texels[id].push(k);
  });
  const around = [1, -1, cols, -cols, cols + 1, cols - 1, -cols + 1, -cols - 1],
    disc: number[] = [],
    broad = new Uint8Array(ids.length),
    part = new Int32Array(ids.length).fill(-1),
    cost = new Float32Array(ids.length).fill(1e9),
    prev = new Int32Array(ids.length).fill(-1);
  for (let j = -FIRM; j <= FIRM; j++)
    for (let i = -FIRM; i <= FIRM; i++) if (i * i + j * j <= FIRM * FIRM) disc.push(j * cols + i);
  texels.forEach((land, id) => {
    const tiled = (k: number) => ids[k] === id && mask[k] > 127;
    /** The connected parts of what `is` says, largest first. */
    const partsOf = (is: (k: number) => boolean): number[][] => {
      const parts: number[][] = [];
      for (const k of land) part[k] = -1;
      for (const k of land) {
        if (part[k] >= 0 || !is(k)) continue;
        const list = [k];
        part[k] = parts.length;
        for (let i = 0; i < list.length; i++)
          for (let n = 0; n < 4; n++) {
            const q = list[i] + around[n];
            if (part[q] >= 0 || !is(q)) continue;
            part[q] = parts.length;
            list.push(q);
          }
        parts.push(list);
      }
      return parts.sort((p, q) => q.length - p.length);
    };
    for (const p of partsOf(tiled).slice(1)) if (p.length < 40) for (const k of p) mask[k] = Math.min(mask[k], 60);
    // what hangs together only by a thread counts as apart
    const firm = partsOf((k) => tiled(k) && disc.every((d) => tiled(k + d)));
    // the cheapest way from the body of the land to every place in it, along the middle of its arms
    let edge = firm[0] ?? [land[land.length >> 1]];
    for (const k of edge) cost[k] = 0;
    for (let round = 0; edge.length && round < 400; round++) {
      const next = new Set<number>();
      for (const k of edge)
        around.forEach((d, n) => {
          const q = k + d;
          if (ids[q] !== id) return;
          const c = cost[k] + (n < 4 ? 1 : 1.42) * (1 + 40 * Math.max(0, GAP - border[q]) ** 1.5 * 4);
          if (c < cost[q] - 1e-4) {
            cost[q] = c;
            prev[q] = k;
            next.add(q);
          }
        });
      edge = [...next];
    }
    const arm = (from: number) => {
      const r = Math.ceil(ARM);
      for (let k = from; k >= 0 && cost[k] > 0; k = prev[k])
        for (let j = -r; j <= r; j++)
          for (let i = -r; i <= r; i++) {
            const q = k + j * cols + i,
              d = Math.hypot(i, j);
            if (ids[q] !== id) continue;
            // however narrow the ground is, an arm never breaks
            const bone = d === 0 || (d < 1.5 && border[q] > 0.6 / TEXELS);
            if (bone || (d <= ARM && border[q] > AIR / TEXELS))
              mask[q] = Math.max(mask[q], Math.min(255, 128 + (ARM - d) * 80));
          }
    };
    const nearest = (p: readonly number[]) => p.reduce((m, k) => (cost[k] < cost[m] ? k : m));
    for (const p of firm.slice(1)) arm(nearest(p));
    for (const p of partsOf(tiled).slice(1)) arm(nearest(p));
    // a tail that is only a thread becomes an arm, too
    for (const p of firm) for (const k of p) for (const d of disc) broad[k + d] = 1;
    for (const p of partsOf((k) => tiled(k) && !broad[k]))
      if (p.length > 12) arm(p.reduce((m, k) => (cost[k] > cost[m] ? k : m)));
    // no strip of land is left without a tile
    const wide = Math.ceil(BARE * TEXELS),
      hasTile = (k: number, r: number) => {
        for (let j = -r; j <= r; j++)
          for (let i = -r; i <= r; i++) {
            const q = k + j * cols + i;
            if (i * i + j * j <= r * r && ids[q] === id && mask[q] > 127) return true;
          }
        return false;
      };
    land
      .filter((k) => mask[k] < 128 && border[k] > AIR / TEXELS && cost[k] < 1e8)
      .sort((p, q) => cost[q] - cost[p])
      .forEach((k) => {
        if (!hasTile(k, wide)) arm(k);
      });
    // every neighbour must be met by the eye, too
    const reach = Math.ceil(REACH * TEXELS);
    for (const other of territories[id].neighbors) {
      let best = -1;
      for (const k of land) {
        if (ids[k + 1] !== other && ids[k - 1] !== other && ids[k + cols] !== other && ids[k - cols] !== other)
          continue;
        if (best < 0 || cost[k] < cost[best]) best = k;
      }
      if (best < 0) continue;
      if (hasTile(best, reach)) continue;
      let end = best;
      while (prev[end] >= 0 && border[end] < AIR / TEXELS && cost[end] > 0) end = prev[end];
      arm(end);
    }
  });
}

/** Size of what lies on a tile, in units: half its width, and how far it reaches north and south of its seat. */
const HALF = 0.52,
  NORTH = 0.6,
  SOUTH = 0.72;

/** Where the dice lie: in the middle of a land, and wherever they have the most room around them. */
export function tileSeats(layout: WorldLayout): Seat[] {
  const { cols, rows, ids, border, coast, width, depth } = layout,
    box = layout.territories.map(() => ({ i0: cols, i1: 0, j0: rows, j1: 0, x: 0, z: 0, n: 0 }));
  ids.forEach((id, k) => {
    if (id < 0) return;
    const b = box[id],
      i = k % cols,
      j = (k / cols) | 0;
    b.i0 = Math.min(b.i0, i);
    b.i1 = Math.max(b.i1, i);
    b.j0 = Math.min(b.j0, j);
    b.j1 = Math.max(b.j1, j);
    b.x += i;
    b.z += j;
    b.n++;
  });
  return box.map((b, id) => {
    if (!b.n) return { x: 0, z: 0, room: 0 };
    // how much of any rectangle belongs to the tile, by sums over its bounding box
    const w = b.i1 - b.i0 + 2,
      h = b.j1 - b.j0 + 2,
      sum = new Int32Array(w * h);
    for (let j = 1; j < h; j++)
      for (let i = 1; i < w; i++) {
        const k = (b.j0 + j - 1) * cols + b.i0 + i - 1,
          own = ids[k] === id && border[k] > GAP && coast[k] > SHORE ? 1 : 0;
        sum[j * w + i] = own + sum[(j - 1) * w + i] + sum[j * w + i - 1] - sum[(j - 1) * w + i - 1];
      }
    const cut = (v: number, top: number) => Math.max(0, Math.min(top - 1, Math.round(v))),
      share = (i: number, j: number, more: number) => {
        const l = i - (HALF + more) * TEXELS,
          r = i + (HALF + more) * TEXELS,
          t = j - (NORTH + more) * TEXELS,
          u = j + (SOUTH + more) * TEXELS,
          [x0, x1, y0, y1] = [cut(l, w), cut(r, w), cut(t, h), cut(u, h)];
        return (sum[y1 * w + x1] - sum[y0 * w + x1] - sum[y1 * w + x0] + sum[y0 * w + x0]) / ((r - l) * (u - t));
      };
    const mi = b.x / b.n - b.i0,
      mj = b.z / b.n - b.j0;
    let best = -9,
      at = { i: mi, j: mj };
    for (let j = 1; j < h; j += 2)
      for (let i = 1; i < w; i += 2) {
        if (ids[(b.j0 + j) * cols + b.i0 + i] !== id) continue;
        const s =
          share(i, j, 0) * 6 + share(i, j, 0.22) * 2 + share(i, j, 0.5) - (Math.hypot(i - mi, j - mj) / TEXELS) * 0.35;
        if (s > best) {
          best = s;
          at = { i, j };
        }
      }
    const i = Math.round(b.i0 + at.i),
      j = Math.round(b.j0 + at.j),
      k = j * cols + i;
    return {
      x: (i + 0.5) / TEXELS - width / 2,
      z: (j + 0.5) / TEXELS - depth / 2,
      room: Math.max(0, Math.min(border[k], coast[k])),
    };
  });
}
