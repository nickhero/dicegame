import type { Territory } from '@dicewars/shared';
import { origins, relax } from './relax';
import { GRAIN, settle } from './settle';

/**
 * The map in world units: 1 unit = 1 grid cell, the origin is the middle of the grid, +x is east, +z is south.
 * Lands are evened out in size (`relax`), drawn together to compact shapes (`settle`), and their borders rounded. This is the only place that knows whose ground a
 * point is: terrain, dice, highlights and the mouse all ask here, so they can never disagree.
 */
export const TEXELS = 16;
const GRID_W = 20;
const GRID_H = 16;
const PAD = 5;
/** How round borders are, in units. */
const SOFT = 0.22;
/** Neighbours share at least this many texels of border, if they can. */
const MEET = 6;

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

  /** `stretch`: how much wider than deep a cell is drawn; `place` finds the seats, or else each lies at the most open point. */
  constructor(
    readonly territories: readonly Territory[],
    readonly stretch = 1,
    place?: (layout: WorldLayout) => Seat[],
  ) {
    this.count = territories.length;
    this.seed =
      territories.reduce((h, t) => (Math.imul(h, 31) + t.cells.length * 7 + (t.cells[0]?.x ?? 0)) | 0, 17) & 0xffff;
    this.ids = this.bakeIds();
    this.coast = this.bakeCoast();
    this.border = this.bakeBorder();
    this.seats = place?.(this) ?? this.findSeats();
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
    const hex = this.territories[0]?.gridType === 'hex',
      grid = new Int16Array(GRID_W * GRID_H).fill(-1),
      cells: { x: number; z: number; id: number }[] = [],
      buckets = new Map<number, typeof cells>(),
      key = (x: number, z: number) => Math.floor(x) * 1000 + Math.floor(z);
    for (const t of this.territories) for (const c of t.cells) grid[c.y * GRID_W + c.x] = t.id;
    for (let r = -3; r < GRID_H + 3; r++)
      for (let c = -3; c < GRID_W + 3; c++) {
        const cell = {
            ...WorldLayout.cell(c, r, hex),
            id: r >= 0 && r < GRID_H && c >= 0 && c < GRID_W ? grid[r * GRID_W + c] : -1,
          },
          k = key(cell.x, cell.z);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k)!.push(cell);
      }
    /** Cells around a point, up to `reach` units away. */
    const around = (x: number, z: number, reach: number, f: (d2: number, id: number) => void) => {
      for (let j = Math.floor(z - reach); j <= Math.floor(z + reach); j++)
        for (let i = Math.floor(x - reach); i <= Math.floor(x + reach); i++)
          for (const c of buckets.get(i * 1000 + j) ?? []) f((c.x - x) ** 2 + (c.z - z) ** 2, c.id);
    };
    const nearest = (x: number, z: number) => {
      let best = 9e9,
        id = -1;
      around(x, z, 1, (d, of) => {
        if (d < best) {
          best = d;
          id = of;
        }
      });
      return id;
    };
    const { cols, rows, count, territories } = this,
      step = TEXELS / GRAIN,
      w = cols / step,
      h = rows / step,
      from = origins(relax(nearest, count, this.width, this.depth), w, h, GRAIN, this.stretch),
      coarse = Int16Array.from({ length: w * h }, (_, k) =>
        from[k * 2] < 50 ? nearest(from[k * 2], from[k * 2 + 1]) : -1,
      );
    settle(coarse, w, count, (p, q) => territories[p].neighbors.includes(q), this.seed);
    const rough = Int16Array.from(
      { length: cols * rows },
      (_, k) => coarse[((k / cols / step) | 0) * w + (((k % cols) / step) | 0)],
    );
    return this.mend(this.round(rough), rough);
  }

  /** Every texel goes with the majority around it: corners become curves. */
  private round(ids: Int16Array): Int16Array {
    const { cols, rows, count } = this,
      out = ids.slice(),
      votes = new Float32Array(count + 1),
      reach = Math.ceil(SOFT * 2 * TEXELS),
      ring: { d: number; w: number }[] = [];
    for (let j = -reach; j <= reach; j += 2)
      for (let i = -reach; i <= reach; i += 2) {
        const r = Math.hypot(i, j) / TEXELS;
        if (r <= SOFT * 2) ring.push({ d: j * cols + i, w: Math.exp((-r * r) / (2 * SOFT * SOFT)) });
      }
    for (let j = reach; j < rows - reach; j++)
      for (let i = reach; i < cols - reach; i++) {
        const k = j * cols + i,
          me = ids[k];
        if (
          ids[k - reach] === me &&
          ids[k + reach] === me &&
          ids[k - reach * cols] === me &&
          ids[k + reach * cols] === me
        )
          continue;
        let most = 0,
          id = me;
        for (const { d, w } of ring) votes[ids[k + d] + 1] += w;
        for (const { d } of ring) {
          const of = ids[k + d];
          if (votes[of + 1] > most) {
            most = votes[of + 1];
            id = of;
          }
          votes[of + 1] = 0;
        }
        out[k] = id;
      }
    return out;
  }

  /** Rounding must not change who meets whom: where it does, the border goes back to what it was. */
  private mend(ids: Int16Array, rough: Int16Array): Int16Array {
    const { cols, rows, territories } = this,
      reach = Math.ceil(SOFT * 2 * TEXELS);
    const touches = (map: Int16Array, f: (a: number, b: number, k: number) => void) => {
      for (let k = 0; k < map.length - cols; k++) {
        const a = map[k];
        if (a < 0) continue;
        for (const b of [map[k + 1], map[k + cols]]) if (b >= 0 && b !== a) f(Math.min(a, b), Math.max(a, b), k);
      }
    };
    const back = (k: number) => {
      const i = k % cols,
        j = (k / cols) | 0;
      for (let b = Math.max(0, j - reach); b <= Math.min(rows - 1, j + reach); b++)
        for (let a = Math.max(0, i - reach); a <= Math.min(cols - 1, i + reach); a++)
          if (Math.hypot(a - i, b - j) <= reach) ids[b * cols + a] = rough[b * cols + a];
    };
    for (let pass = 0; pass < 8; pass++) {
      const met = new Map<number, number>(),
        wrong: number[] = [];
      touches(ids, (a, b, k) => {
        if (!territories[a].neighbors.includes(b)) wrong.push(k);
        met.set(a * 1000 + b, (met.get(a * 1000 + b) ?? 0) + 1);
      });
      touches(rough, (a, b, k) => {
        if (territories[a].neighbors.includes(b) && (met.get(a * 1000 + b) ?? 0) < MEET) wrong.push(k);
      });
      if (!wrong.length) break;
      wrong.forEach(back);
    }
    return ids;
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

  /** The place where one steps from one land into another: in the middle of their border, straight across it. */
  crossing(a: number, b: number): Front {
    const { ids, cols, width, depth } = this,
      mid = this.front(a, b),
      steps: { x: number; z: number; dx: number; dz: number }[] = [];
    for (let k = 0; k < ids.length - cols; k++)
      for (const d of [1, cols]) {
        const [p, q] = [ids[k], ids[k + d]];
        if (!((p === a && q === b) || (p === b && q === a))) continue;
        const s = p === a ? 1 : -1;
        steps.push({
          x: ((k % cols) + 0.5) / TEXELS - width / 2,
          z: (Math.floor(k / cols) + 0.5) / TEXELS - depth / 2,
          dx: d === 1 ? s : 0,
          dz: d === 1 ? 0 : s,
        });
      }
    if (!steps.length) return mid;
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - mid.x, p.z - mid.z),
      at = steps.reduce((m, p) => (far(p) < far(m) ? p : m)),
      near = steps.filter((p) => Math.hypot(p.x - at.x, p.z - at.z) < 1),
      nx = near.reduce((n, p) => n + p.dx, 0),
      nz = near.reduce((n, p) => n + p.dz, 0),
      l = Math.hypot(nx, nz);
    return l ? { x: at.x, z: at.z, nx: nx / l, nz: nz / l } : { ...mid, x: at.x, z: at.z };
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
