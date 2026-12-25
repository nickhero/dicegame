import { fbm2, noise2, TEXELS, type WorldLayout } from '../core/layout';
import { assignBiomes, LIE, type Biome } from './biomes';
import { clamp, lerp, smooth } from './random';
import { planRoads, type Road } from './roads';
import { planPools, planStreams, STREAM, type Pool, type Stream } from './waters';

/** Samples of the height map per unit. */
export const GRID = 8;
/** Radius of the ground around a seat that is perfectly flat, and where it has gone over into the landscape. */
const FLAT = 0.74;
const FLAT_END = 1.2;
/** A seat close to the coast gets a ledge of rock, so its dice never stand over the edge. Too narrow to close a strait. */
const LEDGE = 0.56;
const LEDGE_END = 0.68;
const DEEP = -0.7;

/**
 * The shape of the land, made once per board: how high every point lies, which landscape a territory has,
 * where roads run and water stands. Everything else on the ground is placed on top of this.
 */
export class Land {
  readonly biomes: readonly Biome[];
  /** Height of the ground at every seat. */
  readonly levels: Float32Array;
  readonly roads: readonly Road[];
  readonly pools: readonly Pool[];
  readonly streams: readonly Stream[];
  readonly cols: number;
  readonly rows: number;
  readonly heights: Float32Array;
  /** Distance to the shore including the strips of sand and rock that lie before the coast and belong to nobody. */
  readonly shore: Float32Array;
  /** 0 = rock falls into the sea, 1 = sand runs out into it. */
  readonly beach: Float32Array;
  readonly road: Float32Array;
  /** Above 0 = under water of a pond (or lava), 1 = its middle. */
  readonly pool: Float32Array;

  constructor(readonly layout: WorldLayout) {
    const { width, depth, seats, seed } = layout;
    this.cols = width * GRID + 1;
    this.rows = depth * GRID + 1;
    const n = this.cols * this.rows,
      make = () => new Float32Array(n);
    this.heights = make();
    this.shore = make();
    this.beach = make();
    this.road = make().fill(1);
    this.pool = make().fill(-1);
    this.levels = this.planLevels();
    this.biomes = assignBiomes(seats, this.levels, seed);
    this.biomes.forEach((b, i) => {
      this.levels[i] = clamp(this.levels[i] + LIE[b].rise, b === 'marsh' ? 0.36 : 0.46, 1.5);
    });
    this.roads = planRoads(layout);
    this.stampRoads();
    const coast = this.bakeCoast();
    this.raiseShore(coast);
    this.pools = planPools(this);
    this.streams = planStreams(this, this.pools);
    this.stampPools();
    this.raise(coast);
  }

  heightAt = (x: number, z: number): number => this.sample(this.heights, x, z, DEEP);
  shoreAt = (x: number, z: number): number => this.sample(this.shore, x, z, -8);
  beachAt(x: number, z: number): number {
    return this.sample(this.beach, x, z, 0);
  }
  roadAt = (x: number, z: number): number => this.sample(this.road, x, z, 1);
  poolAt(x: number, z: number): number {
    return this.sample(this.pool, x, z, -1);
  }

  private sample(map: Float32Array, x: number, z: number, outside: number): number {
    const u = (x + this.layout.width / 2) * GRID,
      v = (z + this.layout.depth / 2) * GRID;
    if (u < 0 || v < 0 || u >= this.cols - 1 || v >= this.rows - 1) return outside;
    const i = u | 0,
      j = v | 0,
      fu = u - i,
      fv = v - j,
      k = j * this.cols + i;
    return lerp(lerp(map[k], map[k + 1], fu), lerp(map[k + this.cols], map[k + this.cols + 1], fu), fv);
  }
  private each(f: (k: number, x: number, z: number) => void): void {
    for (let j = 0, k = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++, k++) f(k, i / GRID - this.layout.width / 2, j / GRID - this.layout.depth / 2);
  }
  /** Visits the samples within `r` of a point. */
  private around(x: number, z: number, r: number, f: (k: number, d: number) => void): void {
    const cx = (x + this.layout.width / 2) * GRID,
      cz = (z + this.layout.depth / 2) * GRID,
      q = r * GRID;
    for (let j = Math.max(0, Math.ceil(cz - q)); j <= Math.min(this.rows - 1, cz + q); j++)
      for (let i = Math.max(0, Math.ceil(cx - q)); i <= Math.min(this.cols - 1, cx + q); i++) {
        const d = Math.hypot(i - cx, j - cz) / GRID;
        if (d <= r) f(j * this.cols + i, d);
      }
  }

  /** Low in front, high at the back like the seats of a theatre, so no hill stands before what lies behind it. */
  private planLevels(): Float32Array {
    const { seats, seed } = this.layout,
      z0 = Math.min(...seats.map((s) => s.z)),
      z1 = Math.max(...seats.map((s) => s.z));
    return Float32Array.from(seats, (s) => {
      const back = 1 - (s.z - z0) / Math.max(1, z1 - z0);
      return 0.5 + 0.86 * clamp(back * 0.6 + (fbm2(s.x * 0.2 + 5, s.z * 0.2, seed + 21, 2) - 0.32) * 0.85);
    });
  }

  private stampRoads(): void {
    for (const r of this.roads)
      for (const p of r.points)
        this.around(p.x, p.z, 0.6, (k, d) => {
          if (d < this.road[k]) this.road[k] = d;
        });
  }

  private stampPools(): void {
    for (const p of this.pools)
      this.around(p.x, p.z, p.r * 1.6, (k, d) => {
        const x = (k % this.cols) / GRID,
          z = ((k / this.cols) | 0) / GRID;
        this.pool[k] = Math.max(
          this.pool[k],
          1 - (d / p.r) * (0.78 + noise2(x * 3.1, z * 3.1, this.layout.seed) * 0.5),
        );
      });
    for (const s of this.streams)
      for (const p of s.points)
        this.around(p.x, p.z, 0.45, (k, d) => {
          this.pool[k] = Math.max(this.pool[k], (STREAM - d) * 3);
        });
  }

  /** Decides where the coast is beach or cliff, and how far strips of land reach out before it. */
  private raiseShore(coast: Float32Array): void {
    const { layout, cols, rows } = this,
      { seed } = layout,
      open = this.openWater(),
      sandy = new Float32Array(coast.length),
      mask = new Float32Array(coast.length);
    this.each((k, x, z) => {
      const id = layout.territoryAt(x, z);
      if (id >= 0) {
        mask[k] = 1;
        sandy[k] = LIE[this.biomes[id]].beach;
      }
    });
    const sand = blur(sandy, mask, cols, rows, 5, 2);
    this.each((k, x, z) => {
      const c = coast[k];
      if (c < -2) {
        this.shore[k] = c;
        return;
      }
      this.shore[k] = c + 1.7 * smooth(0.47, 0.7, fbm2(x * 0.5 + 7, z * 0.5, seed + 80)) * open(x, z);
      this.beach[k] = smooth(0.46, 0.6, fbm2(x * 0.24, z * 0.24 + 3, seed + 60, 2) + sand[k]);
    });
    for (const s of layout.seats)
      this.around(s.x, s.z, LEDGE_END, (k, d) => {
        this.shore[k] = Math.max(this.shore[k], LEDGE_END - d);
      });
  }

  private raise(coast: Float32Array): void {
    const { layout, cols, rows, heights } = this,
      { seed, seats } = layout,
      n = cols * rows;
    const level = new Float32Array(n),
      hills = new Float32Array(n),
      steps = new Float32Array(n),
      mask = new Float32Array(n);
    this.each((k, x, z) => {
      const id = layout.territoryAt(x, z);
      if (id < 0) return;
      const lie = LIE[this.biomes[id]];
      mask[k] = 1;
      level[k] = this.levels[id];
      hills[k] = lie.hills;
      steps[k] = lie.terraces;
    });
    const wide = blur(level, mask, cols, rows, 5, 3),
      near = blur(level, mask, cols, rows, 1, 1);
    const rough = blur(hills, mask, cols, rows, 5, 2),
      stairs = blur(steps, mask, cols, rows, 5, 2);
    const seatOf = new Int16Array(n).fill(-1),
      seatDist = new Float32Array(n).fill(9);
    seats.forEach((s, id) =>
      this.around(s.x, s.z, 1.7, (k, d) => {
        if (d < seatDist[k]) {
          seatDist[k] = d;
          seatOf[k] = id;
        }
      }),
    );

    this.each((k, x, z) => {
      const c = coast[k];
      if (c < -2) {
        heights[k] = DEEP;
        return;
      }
      const shore = this.shore[k],
        beach = this.beach[k],
        seat = seatOf[k];
      if (c <= 0) {
        const crag = 0.06 + 0.17 * Math.max(0, Math.round((fbm2(x * 0.9, z * 0.9, seed + 90, 2) - 0.32) * 9));
        const bank =
          shore <= 0
            ? Math.max(DEEP, shore * lerp(5, 0.7, beach))
            : lerp(crag * smooth(0, 0.2, shore), 0.02 + shore * 0.13, beach);
        heights[k] = seat < 0 ? bank : lerp(this.levels[seat], bank, smooth(LEDGE, LEDGE_END, seatDist[k]));
        return;
      }
      const cliffs = smooth(0.42, 0.56, noise2(x * 0.42, z * 0.42, seed + 30)) * smooth(0.06, 0.3, this.road[k]);
      const calm = smooth(FLAT, 1.7, seatDist[k]) * smooth(-0.1, 0.35, this.road[k]);
      let hill = (fbm2(x * 0.62, z * 0.62, seed + 50) - 0.46) * 1.15 * rough[k];
      hill = lerp(hill, Math.round(hill / 0.17) * 0.17, stairs[k]) * calm;
      let h = Math.max(0.16, lerp(wide[k], near[k], cliffs) + hill);
      const ledge = c < 0.3 && noise2(x * 1.7, z * 1.7, seed + 33) > 0.55 ? 0.6 : 1;
      h = lerp(h * ledge, lerp(0.07, h, smooth(0.02, 1.05, c + (shore - c) * 0.15)), beach);
      const pool = this.pool[k];
      if (pool > -0.35) h = lerp(h, Math.max(0.12, wide[k] - 0.07), smooth(-0.35, 0, pool));
      heights[k] = seat < 0 ? h : lerp(this.levels[seat], h, smooth(FLAT, FLAT_END, seatDist[k]));
    });
  }

  /** Distance to the coast at the corners of the grid. */
  private bakeCoast(): Float32Array {
    const { layout } = this,
      out = new Float32Array(this.cols * this.rows),
      q = TEXELS / GRID;
    for (let j = 0, k = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++, k++) {
        const a = clamp(i * q, 1, layout.cols - 1),
          b = clamp(j * q, 1, layout.rows - 1),
          t = b * layout.cols + a;
        out[k] =
          (layout.coast[t] + layout.coast[t - 1] + layout.coast[t - layout.cols] + layout.coast[t - layout.cols - 1]) /
          4;
      }
    return out;
  }

  /** 1 at the open sea, 0 in narrow water: nothing may grow together there that is no neighbour. */
  private openWater(): (x: number, z: number) => number {
    const { layout } = this,
      w = layout.width,
      d = layout.depth,
      map = new Float32Array(w * d);
    for (let j = 0; j < d; j++)
      for (let i = 0; i < w; i++) {
        const x = i + 0.5 - w / 2,
          z = j + 0.5 - d / 2;
        let deep = 0;
        for (let b = -2; b <= 2; b++)
          for (let a = -2; a <= 2; a++) deep = Math.max(deep, -layout.coastAt(x + a, z + b));
        map[j * w + i] = smooth(1.7, 2.5, deep);
      }
    return (x, z) => {
      const u = clamp(x + w / 2 - 0.5, 0, w - 1.001),
        v = clamp(z + d / 2 - 0.5, 0, d - 1.001),
        i = u | 0,
        j = v | 0,
        k = j * w + i;
      return lerp(lerp(map[k], map[k + 1], u - i), lerp(map[k + w], map[k + w + 1], u - i), v - j);
    };
  }
}

/** Mean over a square of `2r+1` samples, `passes` times, counting only samples where `mask` is set. Also fills what lies just outside. */
function blur(
  src: Float32Array,
  mask: Float32Array,
  cols: number,
  rows: number,
  r: number,
  passes: number,
): Float32Array {
  let v = Float32Array.from(src, (s, k) => s * mask[k]),
    m = Float32Array.from(mask);
  const line = (a: Float32Array, start: number, step: number, len: number, out: Float32Array) => {
    let sum = 0;
    for (let q = 0; q < Math.min(r, len); q++) sum += a[start + q * step];
    for (let q = 0; q < len; q++) {
      if (q + r < len) sum += a[start + (q + r) * step];
      if (q - r - 1 >= 0) sum -= a[start + (q - r - 1) * step];
      out[start + q * step] = sum / (2 * r + 1);
    }
  };
  const both = (a: Float32Array) => {
    const t = new Float32Array(a.length),
      o = new Float32Array(a.length);
    for (let j = 0; j < rows; j++) line(a, j * cols, 1, cols, t);
    for (let i = 0; i < cols; i++) line(t, i, cols, rows, o);
    return o;
  };
  for (let p = 0; p < passes; p++) {
    v = both(v);
    m = both(m);
  }
  return v.map((s, k) => (m[k] > 1e-4 ? s / m[k] : 0));
}

const made = new WeakMap<WorldLayout, Land>();
/** The land of a layout; asking again gives the same one. */
export function landOf(layout: WorldLayout): Land {
  let land = made.get(layout);
  if (!land) made.set(layout, (land = new Land(layout)));
  return land;
}
