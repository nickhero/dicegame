import type { Territory } from '@dicewars/shared';

/**
 * The map in world units: 1 unit = 1 grid cell, the origin is the middle of the grid, +x is east, +z is south.
 * Borders are bent by noise so that land looks grown and not stamped. This is the only place that knows whose
 * ground a point is: terrain, dice, highlights and the mouse all ask here, so they can never disagree.
 */
export const TEXELS = 16;
const GRID_W = 20;
const GRID_H = 16;
const PAD = 5;

export interface Seat {
  x: number;
  z: number;
  /** radius of free ground around it, in units */ room: number;
}
export interface Front {
  x: number;
  z: number;
  /** unit vector from a to b */ nx: number;
  nz: number;
}

const hash = (x: number, y: number, s: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, (2147483647 / 3) | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Smooth value noise, 0..1. */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi;
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed),
    b = hash(xi + 1, yi, seed),
    c = hash(xi, yi + 1, seed),
    d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm2 = (x: number, y: number, seed = 0, oct = 3): number => {
  let s = 0,
    a = 0.5,
    n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y, seed + i * 17);
    n += a;
    a *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return s / n;
};

export class WorldLayout {
  /** Extent of the baked maps in units; they cover [-width/2, width/2] x [-depth/2, depth/2]. */
  readonly width = GRID_W + PAD * 2;
  readonly depth = GRID_H + PAD * 2;
  readonly cols = this.width * TEXELS;
  readonly rows = this.depth * TEXELS;
  /** Territory id per texel, -1 = water. */
  readonly ids: Int16Array;
  /** Distance to the nearest border with another territory, in units (land only, up to 8). */
  readonly border: Float32Array;
  /** Signed distance to the coast in units: positive on land, negative on water. */
  readonly coast: Float32Array;
  readonly seats: Seat[];
  readonly count: number;
  readonly seed: number;

  constructor(readonly territories: readonly Territory[]) {
    this.count = territories.length;
    this.seed =
      territories.reduce((h, t) => (Math.imul(h, 31) + t.cells.length * 7 + (t.cells[0]?.x ?? 0)) | 0, 17) & 0xffff;
    this.ids = this.bakeIds();
    this.coast = this.bakeCoast();
    this.border = this.bakeBorder();
    this.seats = this.findSeats();
  }

  /** Middle of a grid cell in world units. */
  static cell(col: number, row: number, hex: boolean): { x: number; z: number } {
    if (!hex) return { x: col - (GRID_W - 1) / 2, z: row - (GRID_H - 1) / 2 };
    // the same proportions as hexCellToPixel() in @dicewars/shared, a little wider to fill the same sea
    const k = 1.12;
    return {
      x: (col * 0.866 - (GRID_W - 1) * 0.433) * k,
      z: (row * 0.75 + (col % 2 === 1 ? 0.375 : 0) - (GRID_H - 0.5) * 0.375) * k * 1.12,
    };
  }

  private bakeIds(): Int16Array {
    const hex = this.territories[0]?.gridType === 'hex';
    const cells: { x: number; z: number; id: number }[] = [];
    const grid = new Int16Array(GRID_W * GRID_H).fill(-1);
    for (const t of this.territories) for (const c of t.cells) grid[c.y * GRID_W + c.x] = t.id;
    const buckets = new Map<number, typeof cells>();
    const key = (x: number, z: number) => Math.floor(x) * 1000 + Math.floor(z);
    for (let r = -2; r < GRID_H + 2; r++)
      for (let c = -2; c < GRID_W + 2; c++) {
        const p = WorldLayout.cell(c, r, hex);
        const id = r >= 0 && r < GRID_H && c >= 0 && c < GRID_W ? grid[r * GRID_W + c] : -1;
        const cell = { ...p, id };
        const k = key(p.x, p.z);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k)!.push(cell);
      }
    const out = new Int16Array(this.cols * this.rows).fill(-1);
    const s = this.seed;
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        const x = (i + 0.5) / TEXELS - this.width / 2,
          z = (j + 0.5) / TEXELS - this.depth / 2;
        const wx =
          x + (fbm2(x * 0.62 + 40, z * 0.62, s) - 0.5) * 1.15 + (noise2(x * 2.6, z * 2.6 + 9, s + 5) - 0.5) * 0.22;
        const wz =
          z + (fbm2(x * 0.62, z * 0.62 + 71, s + 3) - 0.5) * 1.15 + (noise2(x * 2.6 + 33, z * 2.6, s + 6) - 0.5) * 0.22;
        let best = 9e9,
          id = -1;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            for (const c of buckets.get(key(wx + dx, wz + dz)) ?? []) {
              const d = (c.x - wx) ** 2 + (c.z - wz) ** 2;
              if (d < best) {
                best = d;
                id = c.id;
              }
            }
          }
        out[j * this.cols + i] = id;
      }
    return out;
  }

  /** Exact euclidean distance (in units) from every texel to the nearest one where `on` holds. */
  private distance(on: (k: number) => boolean): Float32Array {
    const { cols, rows } = this,
      INF = 1e9;
    const f = new Float32Array(cols * rows);
    for (let k = 0; k < f.length; k++) f[k] = on(k) ? 0 : INF;
    const n = Math.max(cols, rows),
      d = new Float32Array(n),
      v = new Int32Array(n),
      z = new Float32Array(n + 1),
      g = new Float32Array(n);
    const pass = (start: number, step: number, len: number) => {
      for (let q = 0; q < len; q++) g[q] = f[start + q * step];
      let k = 0;
      v[0] = 0;
      z[0] = -INF;
      z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) {
          k--;
          s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        }
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        d[q] = (q - v[k]) ** 2 + g[v[k]];
      }
      for (let q = 0; q < len; q++) f[start + q * step] = d[q];
    };
    for (let i = 0; i < cols; i++) pass(i, cols, rows);
    for (let j = 0; j < rows; j++) pass(j * cols, 1, cols);
    for (let k = 0; k < f.length; k++) f[k] = Math.min(8, Math.sqrt(f[k]) / TEXELS);
    return f;
  }

  private bakeCoast(): Float32Array {
    const land = this.distance((k) => this.ids[k] >= 0),
      sea = this.distance((k) => this.ids[k] < 0);
    for (let k = 0; k < land.length; k++) land[k] = sea[k] - land[k];
    return land;
  }

  private bakeBorder(): Float32Array {
    const { ids, cols, rows } = this;
    return this.distance((k) => {
      const id = ids[k];
      if (id < 0) return false;
      const i = k % cols,
        j = (k / cols) | 0;
      const other = (q: number) => ids[q] >= 0 && ids[q] !== id;
      return (
        (i > 0 && other(k - 1)) ||
        (i < cols - 1 && other(k + 1)) ||
        (j > 0 && other(k - cols)) ||
        (j < rows - 1 && other(k + cols))
      );
    });
  }

  /** The most open point of every territory: that is where its dice stand. */
  private findSeats(): Seat[] {
    const mean = Array.from({ length: this.count }, () => ({ x: 0, z: 0, n: 0 }));
    this.ids.forEach((id, k) => {
      if (id >= 0) {
        const m = mean[id];
        m.x += k % this.cols;
        m.z += (k / this.cols) | 0;
        m.n++;
      }
    });
    const seats: Seat[] = mean.map((m) => ({
      x: (m.x / (m.n || 1) + 0.5) / TEXELS - this.width / 2,
      z: (m.z / (m.n || 1) + 0.5) / TEXELS - this.depth / 2,
      room: 0,
    }));
    const best = new Float32Array(this.count).fill(-9);
    const mids = seats.map((s) => ({ ...s }));
    this.ids.forEach((id, k) => {
      if (id < 0) return;
      const room = Math.min(this.border[k], this.coast[k]);
      const x = ((k % this.cols) + 0.5) / TEXELS - this.width / 2,
        z = (((k / this.cols) | 0) + 0.5) / TEXELS - this.depth / 2;
      const score = Math.min(room, 1.35) - Math.hypot(x - mids[id].x, z - mids[id].z) * 0.12;
      if (score > best[id]) {
        best[id] = score;
        seats[id] = { x, z, room };
      }
    });
    return seats;
  }

  private index(x: number, z: number): number {
    const i = Math.floor((x + this.width / 2) * TEXELS),
      j = Math.floor((z + this.depth / 2) * TEXELS);
    return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? -1 : j * this.cols + i;
  }
  /** Territory under a point, -1 for water. */
  territoryAt(x: number, z: number): number {
    const k = this.index(x, z);
    return k < 0 ? -1 : this.ids[k];
  }
  borderAt(x: number, z: number): number {
    const k = this.index(x, z);
    return k < 0 ? 0 : this.border[k];
  }
  coastAt(x: number, z: number): number {
    const k = this.index(x, z);
    return k < 0 ? -8 : this.coast[k];
  }

  /** Where two neighbours meet: the middle of their common border. Falls back to the midpoint of their seats. */
  front(a: number, b: number): Front {
    const { ids, cols } = this,
      sa = this.seats[a],
      sb = this.seats[b];
    let x = 0,
      z = 0,
      n = 0;
    for (let k = 0; k < ids.length - cols; k++) {
      const p = ids[k];
      if (p !== a && p !== b) continue;
      const o = p === a ? b : a;
      if (ids[k + 1] === o || ids[k + cols] === o) {
        x += k % cols;
        z += (k / cols) | 0;
        n++;
      }
    }
    const l = Math.hypot(sb.x - sa.x, sb.z - sa.z) || 1;
    const dir = { nx: (sb.x - sa.x) / l, nz: (sb.z - sa.z) / l };
    if (!n) return { x: (sa.x + sb.x) / 2, z: (sa.z + sb.z) / 2, ...dir };
    return { x: (x / n + 0.5) / TEXELS - this.width / 2, z: (z / n + 0.5) / TEXELS - this.depth / 2, ...dir };
  }
}
