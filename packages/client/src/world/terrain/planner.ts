import { TEXELS } from '../core/layout';
import type { Land } from './land';
import { MODELS, type Kind } from './models';
import { rngOf, type Rng } from './random';
import { disturbsDice, FACING, fromView, shadeOfView, toView } from './sight';

export interface Spot {
  x: number;
  z: number;
}
export interface Thing extends Spot {
  kind: Kind;
  variant: number;
  y: number;
  yaw: number;
  scale: number;
  /** -1 = nobody's */ territory: number;
  seed: number;
}

export interface Wish {
  /** Tries; the best of them wins. */
  tries?: number;
  /** Higher is better; -Infinity forbids. */
  score?: (x: number, z: number) => number;
  /** How close to things already standing, 1 = side by side, 0.7 = crowns grow into each other. */
  gap?: number;
  /** Largest difference of height under it. */
  slope?: number;
  /** Radius that must be free of roads, as a share of its own. */
  road?: number;
  flat?: boolean;
}

/** Finds free places for things: never on the ground of the dice, never in front of them, rarely over a border. */
export class Planner {
  readonly things: Thing[] = [];
  readonly rng: Rng;
  private readonly taken: { x: number; z: number; r: number }[] = [];
  private readonly inside: number[][];

  constructor(readonly land: Land) {
    const { layout } = land;
    this.rng = rngOf(layout.seed + 303);
    this.inside = layout.seats.map(() => []);
    for (let j = 0; j < layout.rows; j += 2)
      for (let i = 0; i < layout.cols; i += 2) {
        const k = j * layout.cols + i,
          id = layout.ids[k];
        if (id >= 0 && layout.border[k] > 0.12) this.inside[id].push(k);
      }
  }

  /** Size of a territory in square units. */
  area(id: number): number {
    return (this.inside[id].length * 4) / TEXELS ** 2;
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng() * list.length)];
  }
  private point(k: number): Spot {
    const l = this.land.layout;
    return { x: ((k % l.cols) + 0.5) / TEXELS - l.width / 2, z: (((k / l.cols) | 0) + 0.5) / TEXELS - l.depth / 2 };
  }

  crowded(x: number, z: number, r: number, gap = 1): boolean {
    return this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < (t.r + r) * gap);
  }
  occupy(x: number, z: number, r: number): void {
    this.taken.push({ x, z, r });
  }

  /** The best free place in a territory for something of this size. */
  find(id: number, r: number, h: number, w: Wish = {}): Spot | null {
    const { land, inside } = this,
      list = inside[id];
    if (!list.length) return null;
    let best: Spot | null = null,
      top = -Infinity;
    for (let i = 0; i < (w.tries ?? 40); i++) {
      const p = this.point(list[Math.floor(this.rng() * list.length)]);
      if (!this.fits(id, p, r, h, w)) continue;
      const v = (w.score?.(p.x, p.z) ?? 0) + this.rng() * 0.3 - this.hides(id, p, h);
      if (v > top) {
        top = v;
        best = p;
      }
    }
    if (best && land.poolAt(best.x, best.z) > 0) return null;
    return best;
  }

  private fits(id: number, { x, z }: Spot, r: number, h: number, w: Wish): boolean {
    const { land } = this,
      { layout } = land;
    if (layout.borderAt(x, z) < r * 0.7 + 0.1 || land.shoreAt(x, z) < r * 0.7 + 0.04) return false;
    if (land.roadAt(x, z) < Math.min(0.55, r * (w.road ?? 0.75) + 0.08) || land.poolAt(x, z) > -r * 1.1) return false;
    if (this.crowded(x, z, r, w.gap)) return false;
    if (w.slope !== undefined) {
      const y = land.heightAt(x, z);
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (Math.abs(land.heightAt(x + a * r, z + b * r) - y) > w.slope) return false;
    }
    if (layout.territoryAt(x, z) !== id) return false;
    return w.flat
      ? layout.seats.every((s) => Math.hypot(x - s.x, z - s.z) > r + 0.72)
      : !disturbsDice(layout, land.heightAt, x, z, r, h);
  }

  /** How much ground of others, and which borders, would be hidden behind it. */
  private hides(id: number, { x, z }: Spot, h: number): number {
    let bad = 0;
    for (const k of [0.45, 0.9]) {
      const o = fromView(0, -shadeOfView(h) * k),
        t = this.land.layout.territoryAt(x + o.x, z + o.z);
      if (t !== id && t >= 0) bad += 0.55;
    }
    return bad;
  }

  /** Wants to stand beside the dice of its own territory, a little behind them. */
  beside(id: number, off = 1.3): (x: number, z: number) => number {
    const s = this.land.layout.seats[id];
    return (x, z) => {
      const { u, w } = toView(x - s.x, z - s.z);
      return -Math.abs(Math.abs(u) - off) * 0.9 - Math.abs(w + 0.3) * 0.5;
    };
  }
  near(p: Spot, wanted: number): (x: number, z: number) => number {
    return (x, z) => -Math.abs(Math.hypot(x - p.x, z - p.z) - wanted) * 1.4;
  }

  put(kind: Kind, territory: number, p: Spot, o: Partial<Pick<Thing, 'variant' | 'scale' | 'yaw' | 'y'>> = {}): Thing {
    const m = MODELS[kind],
      scale = o.scale ?? 1;
    const t: Thing = {
      kind,
      variant: o.variant ?? Math.floor(this.rng() * m.variants),
      x: p.x,
      z: p.z,
      y: o.y ?? this.land.heightAt(p.x, p.z),
      yaw: o.yaw ?? this.rng() * 6.283,
      scale,
      territory,
      seed: this.rng(),
    };
    this.things.push(t);
    this.occupy(p.x, p.z, m.r * scale);
    return t;
  }
  /** Tries one size after the other and puts the thing where the first one fits. */
  place(
    kind: Kind,
    id: number,
    sizes: readonly number[],
    w: Wish = {},
    o: Partial<Pick<Thing, 'variant' | 'yaw'>> = {},
  ): Thing | null {
    const m = MODELS[kind];
    for (const scale of sizes) {
      const p = this.find(id, m.r * scale, m.h * scale, w);
      if (p) return this.put(kind, id, p, { ...o, scale });
    }
    return null;
  }
  /** Fronts of houses look at the viewer, each turned a little. */
  facing(spread = 0.35): number {
    return FACING + (this.rng() - 0.5) * 2 * spread;
  }
}
